-- « Acheter pour moi » : protéger le livreur, qui avance l'argent, des fausses demandes.
--   1. réservé aux clients avec un compte (pas les invités) ;
--   2. budget plafonné à 2 000 DA au départ, + 1 000 DA par commande déjà livrée,
--      jusqu'au maximum général (errand_purchase_max_dzd) ;
--   3. une seule demande d'achats en cours par client, sinon il suffirait d'en
--      envoyer plusieurs pour dépasser le plafond ;
--   4. numéro confirmé par WhatsApp, comme pour les invités (0029), sans SMS :
--      tant qu'il ne l'est pas, le livreur ne peut rien acheter.

insert into public.platform_settings (key, value) values
  ('errand_purchase_first_dzd', '2000'),
  ('errand_purchase_step_dzd', '1000')
on conflict (key) do nothing;

-- Budget autorisé pour ce client ; 0 = achats impossibles (invité)
create function private.purchase_limit(p_user uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select case when p_user is null or private.is_guest(p_user) then 0 else least(
    coalesce((select value::integer from public.platform_settings where key = 'errand_purchase_max_dzd'), 10000)::bigint,
    coalesce((select value::integer from public.platform_settings where key = 'errand_purchase_first_dzd'), 2000)
      + coalesce((select value::integer from public.platform_settings where key = 'errand_purchase_step_dzd'), 1000)
        * (select count(*) from public.orders where customer_id = p_user and status = 'delivered')
  )::integer end;
$$;
revoke all on function private.purchase_limit(uuid) from public, anon, authenticated;

-- Pour l'écran : le plafond de la personne connectée
create function public.my_purchase_limit() returns integer
language sql stable security definer set search_path = '' as $$
  select private.purchase_limit(auth.uid());
$$;
revoke all on function public.my_purchase_limit() from public, anon;
grant execute on function public.my_purchase_limit() to authenticated;

create function private.guard_purchase() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_limit integer;
begin
  -- Deux demandes envoyées en même temps passent l'une après l'autre
  perform pg_advisory_xact_lock(hashtextextended('purchase:' || new.customer_id::text, 0));
  v_limit := private.purchase_limit(new.customer_id);
  if v_limit = 0 then
    raise exception 'Créez un compte pour demander des achats';
  end if;
  if not exists (select 1 from public.profiles where id = new.customer_id and phone is not null) then
    raise exception 'Ajoutez votre numéro WhatsApp pour demander des achats';
  end if;
  if new.purchase_budget_dzd > v_limit then
    raise exception 'Votre budget d''achat est limité à % DA pour le moment', v_limit;
  end if;
  if exists (
    select 1 from public.orders
    where customer_id = new.customer_id and purchase_budget_dzd is not null
      and status not in ('delivered', 'failed', 'cancelled')
  ) then
    raise exception 'Vous avez déjà une demande d''achats en cours';
  end if;
  return new;
end;
$$;
revoke all on function private.guard_purchase() from public, anon, authenticated;

create trigger orders_guard_purchase
  before insert on public.orders
  for each row when (new.purchase_budget_dzd is not null)
  execute function private.guard_purchase();

-- Confirmation WhatsApp (0029) : toutes les commandes d'un invité, et les achats
-- d'un client avec compte. Une seule fois, tant que le numéro ne change pas.
create or replace function private.set_needs_confirmation() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.needs_confirmation := (new.purchase_budget_dzd is not null or private.is_guest(new.customer_id)) and not exists (
    select 1 from public.client_confirmations c
    join public.profiles p on p.id = c.user_id and p.phone = c.phone
    where c.user_id = new.customer_id
  );
  return new;
end;
$$;
