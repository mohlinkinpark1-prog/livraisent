-- Codes promo (demande de Momo, 24/12/2026).
-- Une réduction sur la livraison, payée par Wassalli en points : le client donne
-- moins d'espèces au livreur, qui reçoit la différence en points à la livraison
-- (1 point = 10 DA, comme les recharges). La boutique touche toujours tout.

create table public.promo_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9]{3,20}$'),
  discount_dzd integer not null check (discount_dzd between 10 and 5000 and discount_dzd % 10 = 0),
  max_uses integer not null check (max_uses between 1 and 100000), -- plafonne ce que le code peut coûter
  first_order_only boolean not null default false,
  expires_at timestamptz,
  is_active boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.promo_codes enable row level security;
revoke all on public.promo_codes from anon, authenticated;
grant select on public.promo_codes to authenticated;
-- La liste des codes n'est pas publique : un client vérifie seulement celui qu'il tape
create policy "codes promo: admin" on public.promo_codes for select to authenticated using (private.is_admin());

alter table public.orders
  add column promo_code_id uuid references public.promo_codes (id) on delete set null,
  add column delivery_discount_dzd integer not null default 0;
alter table public.orders drop constraint orders_total_check;
alter table public.orders
  add constraint orders_discount_check check (delivery_discount_dzd between 0 and delivery_fee_dzd),
  add constraint orders_total_check check (total_dzd = subtotal_dzd + delivery_fee_dzd - delivery_discount_dzd);
create index orders_promo_code_idx on public.orders (promo_code_id) where promo_code_id is not null;

-- Toutes les fonctions qui changent un prix (contre-offre acceptée, achats saisis…)
-- comptent sans réduction ; elle est retirée ici, une fois pour toutes.
create function private.apply_delivery_discount() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.delivery_discount_dzd := least(new.delivery_discount_dzd, new.delivery_fee_dzd);
  new.total_dzd := new.subtotal_dzd + new.delivery_fee_dzd - new.delivery_discount_dzd;
  new.driver_amount_dzd := new.total_dzd - new.shop_amount_dzd - new.platform_amount_dzd;
  return new;
end;
$$;
create trigger orders_apply_delivery_discount
  before update of subtotal_dzd, delivery_fee_dzd, delivery_discount_dzd, total_dzd, driver_amount_dzd on public.orders
  for each row when (old.delivery_discount_dzd > 0 or new.delivery_discount_dzd > 0)
  execute function private.apply_delivery_discount();

-- ---------------------------------------------------------------------------
-- Utiliser un code
-- ---------------------------------------------------------------------------
-- Le code s'il est utilisable par cette personne, verrouillé ; erreur métier sinon.
-- Une seule fois par personne, et par numéro de téléphone (comptes multiples).
create function private.usable_promo(p_code text, p_user uuid, p_order_id uuid default null) returns public.promo_codes
language plpgsql security definer set search_path = '' as $$
declare
  v_promo public.promo_codes;
  v_phone text := (select phone from public.profiles where id = p_user);
begin
  select * into v_promo from public.promo_codes
  where code = upper(regexp_replace(coalesce(p_code, ''), '\s', '', 'g'))
  for update;
  if not found or not v_promo.is_active then
    raise exception 'Code promo inconnu';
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

create function private.apply_promo(p_order public.orders, p_code text) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  v_promo public.promo_codes := private.usable_promo(p_code, p_order.customer_id, p_order.id);
  v_order public.orders;
begin
  update public.orders
  set promo_code_id = v_promo.id, delivery_discount_dzd = least(v_promo.discount_dzd, delivery_fee_dzd)
  where id = p_order.id
  returning * into v_order;
  return v_order;
end;
$$;

-- Avant de commander : la réduction de ce code, en DA
create function public.check_promo_code(p_code text) returns integer
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'Connexion requise';
  end if;
  return (private.usable_promo(p_code, auth.uid())).discount_dzd;
end;
$$;

-- Commander avec un code : tout ou rien, un code refusé ne crée pas de commande
create function public.create_order_with_promo(
  p_promo_code text, p_shop_id uuid, p_items jsonb, p_address text,
  p_lat double precision, p_lng double precision, p_notes text default null, p_delivery_fee_dzd integer default null
) returns public.orders
language sql security definer set search_path = '' as $$
  select private.apply_promo(
    public.create_order(p_shop_id, p_items, p_address, p_lat, p_lng, p_notes, p_delivery_fee_dzd), p_promo_code);
$$;

create function public.create_errand_with_promo(
  p_promo_code text, p_pickup_address text, p_pickup_lat double precision, p_pickup_lng double precision,
  p_address text, p_lat double precision, p_lng double precision, p_description text, p_delivery_fee_dzd integer,
  p_pickup_phone text default null, p_recipient_phone text default null, p_notes text default null,
  p_purchase_budget_dzd integer default null, p_scheduled_for timestamptz default null
) returns public.orders
language sql security definer set search_path = '' as $$
  select private.apply_promo(
    public.create_errand(p_pickup_address, p_pickup_lat, p_pickup_lng, p_address, p_lat, p_lng, p_description,
      p_delivery_fee_dzd, p_pickup_phone, p_recipient_phone, p_notes, p_purchase_budget_dzd, p_scheduled_for), p_promo_code);
$$;

-- ---------------------------------------------------------------------------
-- Le livreur reçoit la réduction en points, à la livraison
-- ---------------------------------------------------------------------------
alter table public.points_entries drop constraint points_entries_kind_check;
alter table public.points_entries add constraint points_entries_kind_check
  check (kind in ('recharge', 'order', 'adjustment', 'promo'));
create unique index points_entries_promo_once on public.points_entries (order_id, user_id) where kind = 'promo';

create function private.credit_promo_points() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_points integer := ceil(new.delivery_discount_dzd / 10.0);
begin
  update public.points_accounts set balance = balance + v_points where user_id = new.driver_id;
  if found then
    insert into public.points_entries (user_id, kind, points, order_id) values (new.driver_id, 'promo', v_points, new.id);
  end if;
  return null;
end;
$$;
create trigger orders_credit_promo_points after update of status on public.orders
  for each row when (old.status is distinct from new.status and new.status = 'delivered' and new.delivery_discount_dzd > 0)
  execute function private.credit_promo_points();

-- ---------------------------------------------------------------------------
-- Côté admin
-- ---------------------------------------------------------------------------
create function public.admin_create_promo(
  p_code text, p_discount_dzd integer, p_max_uses integer,
  p_first_order_only boolean default false, p_expires_at timestamptz default null
) returns public.promo_codes
language plpgsql security definer set search_path = '' as $$
declare
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '\s', '', 'g'));
  v_promo public.promo_codes;
begin
  perform private.assert_admin();
  if v_code !~ '^[A-Z0-9]{3,20}$' then
    raise exception 'Le code doit faire 3 à 20 lettres ou chiffres, sans accent';
  end if;
  if p_discount_dzd is null or p_discount_dzd not between 10 and 5000 or p_discount_dzd % 10 <> 0 then
    raise exception 'Réduction entre 10 et 5000 DA, par tranche de 10 DA';
  end if;
  if p_max_uses is null or p_max_uses not between 1 and 100000 then
    raise exception 'Nombre d''utilisations invalide';
  end if;
  if p_expires_at <= now() then
    raise exception 'La date de fin est déjà passée';
  end if;
  insert into public.promo_codes (code, discount_dzd, max_uses, first_order_only, expires_at, created_by)
  values (v_code, p_discount_dzd, p_max_uses, coalesce(p_first_order_only, false), p_expires_at, auth.uid())
  returning * into v_promo;
  return v_promo;
exception when unique_violation then
  raise exception 'Ce code existe déjà';
end;
$$;

create function public.admin_set_promo_active(p_id uuid, p_active boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.assert_admin();
  update public.promo_codes set is_active = coalesce(p_active, false) where id = p_id;
  if not found then
    raise exception 'Code promo inconnu';
  end if;
end;
$$;

-- Codes, utilisations et réductions déjà données
create function public.admin_list_promos() returns table (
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
  group by c.id order by c.created_at desc;
end;
$$;

revoke all on function private.apply_delivery_discount(), private.usable_promo(text, uuid, uuid),
  private.apply_promo(public.orders, text), private.credit_promo_points() from public, anon, authenticated;
revoke all on function public.check_promo_code(text),
  public.create_order_with_promo(text, uuid, jsonb, text, double precision, double precision, text, integer),
  public.create_errand_with_promo(text, text, double precision, double precision, text, double precision, double precision, text, integer, text, text, text, integer, timestamptz),
  public.admin_create_promo(text, integer, integer, boolean, timestamptz),
  public.admin_set_promo_active(uuid, boolean), public.admin_list_promos() from public, anon;
grant execute on function public.check_promo_code(text),
  public.create_order_with_promo(text, uuid, jsonb, text, double precision, double precision, text, integer),
  public.create_errand_with_promo(text, text, double precision, double precision, text, double precision, double precision, text, integer, text, text, text, integer, timestamptz),
  public.admin_create_promo(text, integer, integer, boolean, timestamptz),
  public.admin_set_promo_active(uuid, boolean), public.admin_list_promos() to authenticated;
