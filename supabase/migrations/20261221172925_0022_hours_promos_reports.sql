-- Heures d'ouverture, promotions des boutiques et signalements (choix de Momo, 21/12/2026).

-- ---------------------------------------------------------------------------
-- 1. Heures d'ouverture : 7 jours (0 = dimanche … 6 = samedi, heure d'Alger),
--    chacun null (fermé) ou {"open": "08:00", "close": "20:00"}. Une fermeture
--    avant l'ouverture passe minuit (18:00 → 02:00). Sans horaires : seul le
--    bouton « ouvert / fermé » de la boutique compte.
-- ---------------------------------------------------------------------------
create function private.valid_opening_hours(p_hours jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select p_hours is null or (
    jsonb_typeof(p_hours) = 'array' and jsonb_array_length(p_hours) = 7
    and not exists (
      select 1 from jsonb_array_elements(p_hours) d
      where not (
        d = 'null'::jsonb
        or (jsonb_typeof(d) = 'object'
            and coalesce(d ->> 'open', '') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
            and coalesce(d ->> 'close', '') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
            and d ->> 'open' <> d ->> 'close')
      )
    )
  );
$$;

alter table public.shops add column opening_hours jsonb
  constraint shops_opening_hours_check check (private.valid_opening_hours(opening_hours));

-- Ouverte à cet instant d'après ses horaires ? (true sans horaires)
create function private.within_opening_hours(p_hours jsonb, p_at timestamptz) returns boolean
language plpgsql stable set search_path = '' as $$
declare
  v_local timestamp := p_at at time zone 'Africa/Algiers';
  v_dow integer := extract(dow from v_local)::integer;
  v_time time := v_local::time;
  v_today jsonb;
  v_yesterday jsonb;
begin
  if p_hours is null then
    return true;
  end if;
  v_today := p_hours -> v_dow;
  v_yesterday := p_hours -> ((v_dow + 6) % 7);
  -- Créneau du jour
  if v_today is not null and v_today <> 'null'::jsonb then
    if (v_today ->> 'open')::time < (v_today ->> 'close')::time then
      if v_time >= (v_today ->> 'open')::time and v_time < (v_today ->> 'close')::time then
        return true;
      end if;
    elsif v_time >= (v_today ->> 'open')::time then
      return true;
    end if;
  end if;
  -- Créneau de la veille qui passe minuit
  if v_yesterday is not null and v_yesterday <> 'null'::jsonb
     and (v_yesterday ->> 'close')::time < (v_yesterday ->> 'open')::time
     and v_time < (v_yesterday ->> 'close')::time then
    return true;
  end if;
  return false;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Promotions : prix barré tant que la promo court (fin facultative)
-- ---------------------------------------------------------------------------
alter table public.products
  add column promo_price_dzd integer check (promo_price_dzd is null or promo_price_dzd > 0),
  add column promo_ends_at timestamptz,
  add constraint products_promo_check check (promo_price_dzd is null or promo_price_dzd < price_dzd);

create function private.effective_price(p public.products) returns integer
language sql stable set search_path = '' as $$
  select case
    when p.promo_price_dzd is not null and (p.promo_ends_at is null or p.promo_ends_at > now())
      then p.promo_price_dzd
    else p.price_dzd
  end;
$$;

-- Commande : heures d'ouverture et prix promo pris en compte
create or replace function public.create_order(
  p_shop_id uuid,
  p_items jsonb,
  p_address text,
  p_lat double precision,
  p_lng double precision,
  p_notes text default null,
  p_delivery_fee_dzd integer default null
) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_shop public.shops;
  v_item jsonb;
  v_qty numeric;
  v_product public.products;
  v_subtotal integer := 0;
  v_fee integer;
  v_pct numeric;
  v_commission integer;
  v_order public.orders;
  v_code text;
begin
  if v_uid is null then
    raise exception 'Connexion requise';
  end if;
  if not exists (select 1 from public.profiles where id = v_uid and is_active) then
    raise exception 'Compte désactivé';
  end if;

  -- Boutique
  select * into v_shop from public.shops where id = p_shop_id;
  if not found or not v_shop.is_active then
    raise exception 'Boutique introuvable';
  end if;
  if not v_shop.is_open then
    raise exception 'Boutique fermée';
  end if;
  if not private.within_opening_hours(v_shop.opening_hours, now()) then
    raise exception 'Boutique fermée à cette heure';
  end if;
  if v_shop.owner_id = v_uid then
    raise exception 'Vous ne pouvez pas commander dans votre propre boutique';
  end if;

  -- Adresse (zone de livraison : Algérie)
  if coalesce(trim(p_address), '') = '' then
    raise exception 'Adresse de livraison obligatoire';
  end if;
  if p_lat is null or p_lng is null
     or p_lat not between 18.9 and 37.2 or p_lng not between -8.7 and 12.0 then
    raise exception 'Adresse hors de la zone de livraison';
  end if;
  if p_notes is not null and length(p_notes) > 500 then
    raise exception 'Indications trop longues (500 caractères maximum)';
  end if;

  -- Prix de livraison : proposé par le client, sinon le prix suggéré
  if p_delivery_fee_dzd is null then
    select value::integer into v_fee from public.platform_settings where key = 'delivery_fee_dzd';
    v_fee := coalesce(v_fee, 0);
  else
    perform private.check_delivery_fee(p_delivery_fee_dzd);
    v_fee := p_delivery_fee_dzd;
  end if;

  -- Articles
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Panier vide';
  end if;
  if jsonb_array_length(p_items) > 50 then
    raise exception 'Trop d''articles dans une seule commande';
  end if;

  -- Regroupe les doublons et valide les quantités dans une table temporaire
  create temp table if not exists pg_temp.order_lines (product_id uuid primary key, quantity integer not null) on commit drop;
  -- « where true » : PostgREST active safeupdate, qui refuse un DELETE sans WHERE
  delete from pg_temp.order_lines where true;

  for v_item in select * from jsonb_array_elements(p_items) loop
    if coalesce(jsonb_typeof(v_item -> 'quantity'), '') <> 'number' then
      raise exception 'Quantité invalide';
    end if;
    v_qty := (v_item ->> 'quantity')::numeric;
    if v_qty <> trunc(v_qty) or v_qty < 1 or v_qty > 99 then
      raise exception 'Quantité invalide';
    end if;
    begin
      insert into pg_temp.order_lines (product_id, quantity)
      values ((v_item ->> 'product_id')::uuid, v_qty::integer)
      on conflict (product_id) do update set quantity = pg_temp.order_lines.quantity + excluded.quantity;
    exception when invalid_text_representation or not_null_violation then
      raise exception 'Produit introuvable dans cette boutique';
    end;
  end loop;

  if exists (select 1 from pg_temp.order_lines where quantity > 99) then
    raise exception 'Quantité invalide';
  end if;

  -- Prix relus en base (promotion en cours comprise) ; produit d'une autre boutique ou indisponible = refus
  for v_item in select to_jsonb(l) from pg_temp.order_lines l loop
    select * into v_product from public.products where id = (v_item ->> 'product_id')::uuid;
    if not found or v_product.shop_id <> p_shop_id then
      raise exception 'Produit introuvable dans cette boutique';
    end if;
    if not v_product.is_available then
      raise exception 'Produit indisponible : %', v_product.name;
    end if;
    v_subtotal := v_subtotal + private.effective_price(v_product) * (v_item ->> 'quantity')::integer;
  end loop;

  -- Commission plateforme sur le sous-total (le livreur garde toute la livraison)
  select value::numeric into v_pct from public.platform_settings where key = 'platform_commission_pct';
  v_commission := round(v_subtotal * coalesce(v_pct, 0) / 100)::integer;

  insert into public.orders (
    customer_id, shop_id, status,
    subtotal_dzd, delivery_fee_dzd, total_dzd,
    shop_amount_dzd, driver_amount_dzd, platform_amount_dzd,
    delivery_address, delivery_lat, delivery_lng, notes
  ) values (
    v_uid, p_shop_id, 'pending',
    v_subtotal, v_fee, v_subtotal + v_fee,
    v_subtotal - v_commission, v_fee, v_commission,
    trim(p_address), p_lat, p_lng, nullif(trim(p_notes), '')
  ) returning * into v_order;

  insert into public.order_items (order_id, product_id, product_name, unit_price_dzd, quantity)
  select v_order.id, p.id, p.name, private.effective_price(p), l.quantity
  from pg_temp.order_lines l
  join public.products p on p.id = l.product_id;

  -- Code à 4 chiffres tiré d'un UUID v4 (aléa cryptographique de Postgres)
  v_code := lpad(
    (('x' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))::bit(32)::bigint % 10000)::text,
    4, '0'
  );
  insert into public.delivery_codes (order_id, code) values (v_order.id, v_code);

  return v_order;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Signalements : le client, le livreur ou la boutique d'une commande (ou
--    n'importe qui, sans commande) signale un problème ; l'admin le traite.
-- ---------------------------------------------------------------------------
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  order_id uuid references public.orders (id) on delete set null,
  category text not null check (category in ('retard', 'colis', 'paiement', 'comportement', 'securite', 'autre')),
  message text not null check (length(message) between 1 and 1000),
  status text not null default 'open' check (status in ('open', 'resolved')),
  admin_note text check (admin_note is null or length(admin_note) <= 1000),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index reports_open_idx on public.reports (created_at) where status = 'open';
create index reports_reporter_idx on public.reports (reporter_id, created_at desc);
alter table public.reports enable row level security;
revoke insert, update, delete on public.reports from anon, authenticated;

create policy "signalements: lecture auteur ou admin" on public.reports
  for select to authenticated using (reporter_id = auth.uid() or private.is_admin());

create function public.create_report(p_category text, p_message text, p_order_id uuid default null)
returns public.reports
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_message text := trim(coalesce(p_message, ''));
  v_report public.reports;
begin
  if v_uid is null then
    raise exception 'Connexion requise';
  end if;
  if p_category is null or p_category not in ('retard', 'colis', 'paiement', 'comportement', 'securite', 'autre') then
    raise exception 'Choisissez le type de problème';
  end if;
  if v_message = '' then
    raise exception 'Décrivez le problème';
  end if;
  if length(v_message) > 1000 then
    raise exception 'Description trop longue (1000 caractères maximum)';
  end if;
  if p_order_id is not null and not exists (
    select 1 from public.orders o
    left join public.shops s on s.id = o.shop_id
    where o.id = p_order_id and v_uid in (o.customer_id, o.driver_id, s.owner_id)
  ) then
    raise exception 'Commande introuvable';
  end if;
  if (select count(*) from public.reports where reporter_id = v_uid and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'Trop de signalements, réessayez plus tard';
  end if;

  insert into public.reports (reporter_id, order_id, category, message)
  values (v_uid, p_order_id, p_category, v_message)
  returning * into v_report;
  return v_report;
end;
$$;
revoke all on function public.create_report(text, text, uuid) from public, anon;
grant execute on function public.create_report(text, text, uuid) to authenticated;

create function public.admin_resolve_report(p_report_id uuid, p_note text default null)
returns public.reports
language plpgsql security definer set search_path = '' as $$
declare
  v_report public.reports;
begin
  perform private.assert_admin();
  update public.reports
  set status = 'resolved', resolved_at = now(), admin_note = nullif(trim(coalesce(p_note, '')), '')
  where id = p_report_id
  returning * into v_report;
  if not found then
    raise exception 'Signalement introuvable';
  end if;
  return v_report;
end;
$$;
revoke all on function public.admin_resolve_report(uuid, text) from public, anon;
grant execute on function public.admin_resolve_report(uuid, text) to authenticated;
