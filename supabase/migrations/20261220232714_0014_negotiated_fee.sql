-- Prix de livraison négocié (choix de Momo, 21/12/2026) :
-- 1. le client propose un prix en commandant (prix suggéré par défaut) ;
-- 2. un livreur accepte la course à ce prix (driver_accept_order, inchangé)
--    ou fait une contre-offre (driver_counter_offer) ;
-- 3. le client accepte une contre-offre : la course est attribuée à ce
--    livreur au nouveau prix (customer_accept_counter_offer), ou la refuse.

insert into public.platform_settings (key, value) values
  ('delivery_fee_min_dzd', '100'),
  ('delivery_fee_max_dzd', '3000')
on conflict (key) do nothing;
-- delivery_fee_dzd reste le prix suggéré au client

-- Fourchette autorisée ; lève une erreur métier sinon
create function private.check_delivery_fee(p_fee integer) returns void
language plpgsql stable security definer set search_path = '' as $$
declare
  v_min integer;
  v_max integer;
begin
  select value::integer into v_min from public.platform_settings where key = 'delivery_fee_min_dzd';
  select value::integer into v_max from public.platform_settings where key = 'delivery_fee_max_dzd';
  v_min := coalesce(v_min, 0);
  v_max := coalesce(v_max, 100000);
  if p_fee is null or p_fee < v_min or p_fee > v_max then
    raise exception 'Prix de livraison entre % et % DA', v_min, v_max;
  end if;
end;
$$;
revoke all on function private.check_delivery_fee(integer) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- create_order : nouveau paramètre p_delivery_fee_dzd (prix proposé)
-- ---------------------------------------------------------------------------
drop function public.create_order(uuid, jsonb, text, double precision, double precision, text);

create function public.create_order(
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

  -- Prix relus en base ; produit d'une autre boutique ou indisponible = refus
  for v_item in select to_jsonb(l) from pg_temp.order_lines l loop
    select * into v_product from public.products where id = (v_item ->> 'product_id')::uuid;
    if not found or v_product.shop_id <> p_shop_id then
      raise exception 'Produit introuvable dans cette boutique';
    end if;
    if not v_product.is_available then
      raise exception 'Produit indisponible : %', v_product.name;
    end if;
    v_subtotal := v_subtotal + v_product.price_dzd * (v_item ->> 'quantity')::integer;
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
  select v_order.id, p.id, p.name, p.price_dzd, l.quantity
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

revoke all on function public.create_order(uuid, jsonb, text, double precision, double precision, text, integer) from public, anon;
grant execute on function public.create_order(uuid, jsonb, text, double precision, double precision, text, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Contre-offres des livreurs
-- ---------------------------------------------------------------------------
create table public.fee_counter_offers (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  driver_id uuid not null references public.profiles (id) on delete cascade,
  fee_dzd integer not null check (fee_dzd > 0),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  unique (order_id, driver_id)
);
create index fee_counter_offers_driver_id_idx on public.fee_counter_offers (driver_id);

alter table public.fee_counter_offers enable row level security;
-- Écritures uniquement par les fonctions ci-dessous
revoke insert, update, delete on public.fee_counter_offers from anon, authenticated;

create policy "contre-offres: le livreur, le client de la commande, l'admin" on public.fee_counter_offers
  for select to authenticated using (
    driver_id = (select auth.uid())
    or exists (select 1 from public.orders o where o.id = order_id and o.customer_id = (select auth.uid()))
    or (select private.is_admin())
  );

-- Livreur actif, en ligne et sans course en cours ; sinon erreur métier
create function private.assert_driver_available(p_driver uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (
    select 1
    from public.profiles p
    join public.driver_profiles d on d.id = p.id
    where p.id = p_driver and p.role = 'livreur' and p.is_active and d.is_active
  ) then
    raise exception 'Réservé aux livreurs';
  end if;
  if not exists (select 1 from public.driver_profiles where id = p_driver and is_online) then
    raise exception 'Passez en ligne pour accepter une course';
  end if;
  if exists (
    select 1 from public.orders
    where driver_id = p_driver and status in ('assigned', 'picked_up')
  ) then
    raise exception 'Terminez d''abord votre course en cours';
  end if;
end;
$$;
revoke all on function private.assert_driver_available(uuid) from public, anon, authenticated;

-- Le livreur propose un autre prix pour une course prête (remplace sa contre-offre précédente)
create function public.driver_counter_offer(p_order_id uuid, p_fee_dzd integer)
returns public.fee_counter_offers
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_order public.orders;
  v_offer public.fee_counter_offers;
begin
  if v_uid is null then
    raise exception 'Connexion requise';
  end if;
  perform private.assert_driver_available(v_uid);
  perform private.check_delivery_fee(p_fee_dzd);

  select * into v_order from public.orders where id = p_order_id;
  if not found or v_order.status <> 'ready' or v_order.driver_id is not null then
    raise exception 'Course déjà prise';
  end if;
  if p_fee_dzd = v_order.delivery_fee_dzd then
    raise exception 'Même prix que le client : acceptez directement la course';
  end if;

  insert into public.fee_counter_offers (order_id, driver_id, fee_dzd)
  values (p_order_id, v_uid, p_fee_dzd)
  on conflict (order_id, driver_id) do update
    set fee_dzd = excluded.fee_dzd, status = 'pending', created_at = now()
  returning * into v_offer;
  return v_offer;
end;
$$;
revoke all on function public.driver_counter_offer(uuid, integer) from public, anon;
grant execute on function public.driver_counter_offer(uuid, integer) to authenticated;

-- Le client accepte une contre-offre : course attribuée à ce livreur au nouveau prix
create function public.customer_accept_counter_offer(p_offer_id uuid)
returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_offer public.fee_counter_offers;
  v_order public.orders;
begin
  if v_uid is null then
    raise exception 'Connexion requise';
  end if;

  select * into v_offer from public.fee_counter_offers where id = p_offer_id;
  if not found
     or not exists (select 1 from public.orders where id = v_offer.order_id and customer_id = v_uid) then
    raise exception 'Offre introuvable';
  end if;
  if v_offer.status <> 'pending' then
    raise exception 'Cette offre n''est plus valable';
  end if;

  -- Verrou de la commande : pas de course simultanée avec un « Accepter » livreur
  select * into v_order from public.orders where id = v_offer.order_id for update;
  if v_order.status <> 'ready' or v_order.driver_id is not null then
    raise exception 'Un livreur a déjà pris la course';
  end if;

  begin
    perform private.assert_driver_available(v_offer.driver_id);
  exception when raise_exception then
    raise exception 'Ce livreur n''est plus disponible';
  end;

  -- Avant l'UPDATE de la commande : son trigger refuse les offres encore en attente
  update public.fee_counter_offers set status = 'accepted' where id = p_offer_id;

  update public.orders
  set driver_id = v_offer.driver_id,
      status = 'assigned',
      assigned_at = now(),
      delivery_fee_dzd = v_offer.fee_dzd,
      total_dzd = subtotal_dzd + v_offer.fee_dzd,
      driver_amount_dzd = v_offer.fee_dzd
  where id = v_order.id
  returning * into v_order;

  return v_order;
end;
$$;
revoke all on function public.customer_accept_counter_offer(uuid) from public, anon;
grant execute on function public.customer_accept_counter_offer(uuid) to authenticated;

-- Le client refuse une contre-offre (le livreur peut en refaire une)
create function public.customer_decline_counter_offer(p_offer_id uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Connexion requise';
  end if;
  update public.fee_counter_offers f
  set status = 'declined'
  where f.id = p_offer_id and f.status = 'pending'
    and exists (select 1 from public.orders o where o.id = f.order_id and o.customer_id = v_uid);
  if not found then
    raise exception 'Offre introuvable';
  end if;
end;
$$;
revoke all on function public.customer_decline_counter_offer(uuid) from public, anon;
grant execute on function public.customer_decline_counter_offer(uuid) to authenticated;

-- Quand un livreur accepte au prix du client, les contre-offres restantes tombent
create function private.close_counter_offers() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.fee_counter_offers set status = 'declined'
  where order_id = new.id and status = 'pending';
  return new;
end;
$$;
create trigger orders_close_counter_offers
  after update of driver_id on public.orders
  for each row when (old.driver_id is null and new.driver_id is not null)
  execute function private.close_counter_offers();

-- Le client voit arriver les contre-offres en direct
alter publication supabase_realtime add table public.fee_counter_offers;
