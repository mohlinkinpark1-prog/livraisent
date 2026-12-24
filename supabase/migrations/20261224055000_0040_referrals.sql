-- Parrainage (demande de Momo, 24/12/2026) : un client en invite un autre, les deux
-- gagnent une réduction, payée par Wassalli comme les codes promo (0037).
--   * le code du parrain est un code promo réservé à la première commande ;
--   * quand cette commande est livrée, le parrain reçoit un code personnel, valable
--     une fois. 20 filleuls au plus par parrain : le coût reste borné.
insert into public.platform_settings (key, value) values
  ('referral_discount_dzd', '100'),
  ('referral_max', '20')
on conflict (key) do nothing;

alter table public.promo_codes
  add column referrer_id uuid references public.profiles (id) on delete cascade,   -- code à partager
  add column owner_id uuid references public.profiles (id) on delete cascade,      -- code personnel
  add column reward_order_id uuid references public.orders (id) on delete set null, -- commande du filleul
  add constraint promo_codes_one_kind check (referrer_id is null or owner_id is null);
create unique index promo_codes_referrer_once on public.promo_codes (referrer_id) where referrer_id is not null;
create unique index promo_codes_reward_once on public.promo_codes (reward_order_id) where reward_order_id is not null;
create index promo_codes_owner_idx on public.promo_codes (owner_id) where owner_id is not null;

-- 7 caractères sans O/0 ni I/1, faciles à dicter
create function private.random_promo_code(p_prefix text) returns text
language sql volatile set search_path = '' as $$
  select p_prefix || string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + get_byte(b.bytes, i) % 32, 1), '')
  from (select decode(replace(gen_random_uuid()::text, '-', ''), 'hex') as bytes) b, generate_series(0, 4) i;
$$;
revoke all on function private.random_promo_code(text) from public, anon, authenticated;

-- 0037, avec les règles du parrainage en plus
create or replace function private.usable_promo(p_code text, p_user uuid, p_order_id uuid default null) returns public.promo_codes
language plpgsql security definer set search_path = '' as $$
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
$$;

-- Le code à partager, créé la première fois ; null pour un invité ou sans numéro
create function public.my_referral() returns table (code text, discount_dzd integer, friends bigint)
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_amount integer := coalesce((select value::integer from public.platform_settings where key = 'referral_discount_dzd'), 100);
  v_max integer := coalesce((select value::integer from public.platform_settings where key = 'referral_max'), 20);
begin
  if not exists (select 1 from public.profiles where id = v_uid and role = 'client' and is_active and phone is not null)
     or private.is_guest(v_uid) then
    return;
  end if;
  insert into public.promo_codes (code, discount_dzd, max_uses, first_order_only, referrer_id)
  values (private.random_promo_code('AMI'), v_amount, v_max, true, v_uid)
  on conflict do nothing;
  return query
  select c.code, c.discount_dzd,
    (select count(*) from public.orders o where o.promo_code_id = c.id and o.status = 'delivered')
  from public.promo_codes c where c.referrer_id = v_uid and c.is_active;
end;
$$;

-- Réductions gagnées et pas encore utilisées
create function public.my_rewards() returns table (code text, discount_dzd integer)
language sql stable security definer set search_path = '' as $$
  select c.code, c.discount_dzd from public.promo_codes c
  where c.owner_id = auth.uid() and c.is_active and (c.expires_at is null or c.expires_at > now())
    and not exists (select 1 from public.orders o where o.promo_code_id = c.id and o.status not in ('cancelled', 'failed'))
  order by c.created_at;
$$;

create function private.reward_referrer() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.promo_codes (code, discount_dzd, max_uses, owner_id, reward_order_id)
  select private.random_promo_code('MERCI'), c.discount_dzd, 1, c.referrer_id, new.id
  from public.promo_codes c join public.profiles p on p.id = c.referrer_id
  where c.id = new.promo_code_id and p.is_active
  on conflict do nothing;
  return null;
end;
$$;
create trigger orders_reward_referrer after update of status on public.orders
  for each row when (old.status is distinct from new.status and new.status = 'delivered' and new.promo_code_id is not null)
  execute function private.reward_referrer();

-- Compte vidé : son code de parrainage et ses réductions s'arrêtent
create or replace function private.forget_account() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.favorite_shops where user_id = new.id;
  update public.promo_codes set is_active = false where new.id in (referrer_id, owner_id);
  return null;
end;
$$;

-- L'admin ne voit dans sa liste que ses propres codes ; le parrainage a son total
create or replace function public.admin_list_promos() returns table (
  id uuid, code text, discount_dzd integer, max_uses integer, first_order_only boolean, expires_at timestamptz,
  is_active boolean, uses bigint, given_dzd bigint
)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.assert_admin();
  return query
  select c.id, c.code, c.discount_dzd, c.max_uses, c.first_order_only, c.expires_at, c.is_active,
    count(o.id), coalesce(sum(o.delivery_discount_dzd) filter (where o.status = 'delivered'), 0)
  from public.promo_codes c
  left join public.orders o on o.promo_code_id = c.id and o.status not in ('cancelled', 'failed')
  where c.referrer_id is null and c.owner_id is null
  group by c.id order by c.created_at desc;
end;
$$;

create function public.admin_referral_stats() returns table (friends bigint, given_dzd bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.assert_admin();
  return query
  select count(*) filter (where c.referrer_id is not null), coalesce(sum(o.delivery_discount_dzd), 0)
  from public.orders o join public.promo_codes c on c.id = o.promo_code_id
  where o.status = 'delivered' and (c.referrer_id is not null or c.owner_id is not null);
end;
$$;

revoke all on function private.reward_referrer() from public, anon, authenticated;
revoke all on function public.my_referral(), public.my_rewards(), public.admin_referral_stats() from public, anon;
grant execute on function public.my_referral(), public.my_rewards(), public.admin_referral_stats() to authenticated;
