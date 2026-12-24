-- Contrôles trouvés manquants à la revue de sécurité du 24/12/2026.

-- ---------------------------------------------------------------------------
-- 1. Donner une course à un livreur : jamais la sienne, jamais deux à la fois.
--    Valable pour « Accepter » comme pour une contre-offre acceptée.
-- ---------------------------------------------------------------------------
create function private.same_person(p_a uuid, p_b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_a = p_b or exists (
    select 1 from public.profiles a join public.profiles b on b.phone = a.phone
    where a.id = p_a and b.id = p_b
  );
$$;
revoke all on function private.same_person(uuid, uuid) from public, anon, authenticated;

create function private.guard_driver_assignment() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Sinon il connaît le code de livraison, et une réduction lui est rendue en points
  if private.same_person(new.driver_id, new.customer_id) then
    raise exception 'Vous ne pouvez pas livrer votre propre commande';
  end if;
  -- Verrou du livreur : deux acceptations au même instant passent l'une après l'autre
  perform 1 from public.driver_profiles where id = new.driver_id for no key update;
  if exists (
    select 1 from public.orders
    where driver_id = new.driver_id and id <> new.id and status in ('assigned', 'picked_up')
  ) then
    if auth.uid() = new.driver_id then
      raise exception 'Terminez d''abord votre course en cours';
    end if;
    raise exception 'Ce livreur n''est plus disponible'; -- vu par le client (contre-offre)
  end if;
  return new;
end;
$$;
revoke all on function private.guard_driver_assignment() from public, anon, authenticated;
create trigger orders_guard_driver_assignment before update of driver_id on public.orders
  for each row when (new.driver_id is not null and new.driver_id is distinct from old.driver_id)
  execute function private.guard_driver_assignment();

create function private.guard_own_counter_offer() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if private.same_person(new.driver_id, (select customer_id from public.orders where id = new.order_id)) then
    raise exception 'Vous ne pouvez pas livrer votre propre commande';
  end if;
  return new;
end;
$$;
revoke all on function private.guard_own_counter_offer() from public, anon, authenticated;
create trigger fee_counter_offers_guard_own before insert on public.fee_counter_offers
  for each row execute function private.guard_own_counter_offer();

-- ---------------------------------------------------------------------------
-- 2. Code promo : un numéro de téléphone est toujours demandé.
-- ---------------------------------------------------------------------------
create or replace function private.usable_promo(p_code text, p_user uuid, p_order_id uuid DEFAULT NULL::uuid)
 RETURNS promo_codes
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_promo public.promo_codes;
  v_phone text := (select phone from public.profiles where id = p_user);
begin
  select * into v_promo from public.promo_codes
  where code = upper(regexp_replace(coalesce(p_code, ''), '\s', '', 'g'))
  for update;
  if not found or not v_promo.is_active or v_promo.owner_id <> p_user then
    raise exception 'Code promo inconnu';
  end if;
  if v_promo.referrer_id is not null then
    if v_promo.referrer_id = p_user or exists (select 1 from public.profiles where id = v_promo.referrer_id and phone = v_phone) then
      raise exception 'C''est votre propre code : partagez-le avec un ami';
    end if;
    -- Un numéro et un compte : sinon le même ami reviendrait sans fin
    if v_phone is null or private.is_guest(p_user) then
      raise exception 'Créez un compte avec votre numéro pour utiliser un code de parrainage';
    end if;
  end if;
  -- Sans numéro, une personne sans compte reprendrait le même code à chaque visite
  if v_phone is null then
    raise exception 'Ajoutez votre numéro de téléphone à votre compte pour utiliser un code promo';
  end if;
  if v_promo.expires_at <= now() then
    raise exception 'Ce code promo est expiré';
  end if;
  if (select count(*) from public.orders where promo_code_id = v_promo.id and status not in ('cancelled', 'failed')) >= v_promo.max_uses then
    raise exception 'Ce code promo est épuisé';
  end if;
  if exists (
    select 1 from public.orders o join public.profiles p on p.id = o.customer_id
    where o.promo_code_id = v_promo.id and o.status not in ('cancelled', 'failed')
      and (o.customer_id = p_user or p.phone = v_phone)
  ) then
    raise exception 'Vous avez déjà utilisé ce code promo';
  end if;
  if v_promo.first_order_only and exists (
    select 1 from public.orders o join public.profiles p on p.id = o.customer_id
    where o.id is distinct from p_order_id and o.status not in ('cancelled', 'failed')
      and (o.customer_id = p_user or p.phone = v_phone)
  ) then
    raise exception 'Ce code promo est réservé à la première commande';
  end if;
  return v_promo;
end;
$function$;

-- ---------------------------------------------------------------------------
-- 3. Trop de commandes ouvertes : une personne ne peut pas inonder boutiques et livreurs.
-- ---------------------------------------------------------------------------
create function private.limit_open_orders() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.orders
      where customer_id = new.customer_id and status not in ('delivered', 'cancelled', 'failed')) >= 10 then
    raise exception 'Vous avez trop de commandes en cours : attendez qu''une se termine';
  end if;
  return new;
end;
$$;
revoke all on function private.limit_open_orders() from public, anon, authenticated;
create trigger orders_limit_open before insert on public.orders
  for each row execute function private.limit_open_orders();

-- ---------------------------------------------------------------------------
-- 4. Notifications : seulement vers les vrais services des navigateurs, et
--    l'appareil suit la personne connectée (téléphone partagé, changement de compte).
-- ---------------------------------------------------------------------------
alter table public.push_subscriptions add constraint push_subscriptions_endpoint_check check (
  endpoint ~ '^https://([a-z0-9-]+\.)+(googleapis\.com|google\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)/'
  and length(endpoint) <= 1000
);
revoke update on public.push_subscriptions from anon, authenticated;

create function public.register_push_device(p_endpoint text, p_keys jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'Connexion requise';
  end if;
  insert into public.push_subscriptions (user_id, endpoint, keys)
  values (auth.uid(), p_endpoint, p_keys)
  on conflict (endpoint) do update set user_id = excluded.user_id, keys = excluded.keys;
end;
$$;
revoke all on function public.register_push_device(text, jsonb) from public, anon;
grant execute on function public.register_push_device(text, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Position du livreur : le client et la boutique la voient pendant la course,
--    plus une fois la commande terminée.
-- ---------------------------------------------------------------------------
alter policy "tracking: lecture" on public.order_tracking using (
  (select private.is_admin())
  or driver_id = (select auth.uid())
  or ((private.is_order_customer(order_id) or private.is_order_shop(order_id))
      and exists (select 1 from public.orders o where o.id = order_id and o.status in ('assigned', 'picked_up')))
);

-- ---------------------------------------------------------------------------
-- 6. Droits jamais utilisés par l'app.
-- ---------------------------------------------------------------------------
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;
