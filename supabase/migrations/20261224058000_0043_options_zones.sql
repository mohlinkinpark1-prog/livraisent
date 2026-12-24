-- Choix sur un produit et zone de livraison (demandes de Momo, 24/12/2026).

-- ---------------------------------------------------------------------------
-- 1. Choix : [{"name": "Taille", "multiple": false, "choices": [{"name": "M", "price_dzd": 0}]}]
--    Un groupe simple demande exactement un choix ; un groupe multiple est facultatif.
-- ---------------------------------------------------------------------------
alter table public.products add column options jsonb not null default '[]';
-- Choix faits : {"Taille": ["M"]}. Le nom de la ligne les contient déjà ; ceci sert à recommander.
alter table public.order_items add column choices jsonb not null default '{}';

create function private.check_product_options() returns trigger
language plpgsql set search_path = '' as $$
declare
  g jsonb;
  c jsonb;
begin
  if jsonb_typeof(new.options) <> 'array' or jsonb_array_length(new.options) > 5 then
    raise exception 'Cinq groupes de choix maximum';
  end if;
  for g in select * from jsonb_array_elements(new.options) loop
    if jsonb_typeof(g) <> 'object' or jsonb_typeof(g -> 'name') is distinct from 'string'
       or length(trim(g ->> 'name')) not between 1 and 40
       or jsonb_typeof(g -> 'multiple') is distinct from 'boolean'
       or jsonb_typeof(g -> 'choices') is distinct from 'array' then
      raise exception 'Choix invalides';
    end if;
    if jsonb_array_length(g -> 'choices') not between 1 and 20 then
      raise exception 'Entre 1 et 20 choix par groupe';
    end if;
    for c in select * from jsonb_array_elements(g -> 'choices') loop
      if jsonb_typeof(c) <> 'object' or jsonb_typeof(c -> 'name') is distinct from 'string'
         or length(trim(c ->> 'name')) not between 1 and 40
         or jsonb_typeof(c -> 'price_dzd') is distinct from 'number'
         or (c ->> 'price_dzd')::numeric <> trunc((c ->> 'price_dzd')::numeric)
         or (c ->> 'price_dzd')::numeric not between 0 and 100000 then
        raise exception 'Choix invalides';
      end if;
    end loop;
    if (select count(distinct x ->> 'name') <> count(*) from jsonb_array_elements(g -> 'choices') x) then
      raise exception 'Deux choix portent le même nom';
    end if;
  end loop;
  if (select count(distinct x ->> 'name') <> count(*) from jsonb_array_elements(new.options) x) then
    raise exception 'Deux groupes de choix portent le même nom';
  end if;
  return new;
end;
$$;
create trigger products_check_options before insert or update of options on public.products
  for each row execute function private.check_product_options();

-- Vérifie les choix du client et les remet dans l'ordre du produit :
-- {"choices": {…}, "label": " (M, Fromage)", "extra": 100}
create function private.read_choices(p_product public.products, p_choices jsonb) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  g jsonb;
  c jsonb;
  v_asked jsonb;
  v_names jsonb;
  v_choices jsonb := '{}';
  v_labels text[] := '{}';
  v_extra integer := 0;
begin
  p_choices := coalesce(nullif(p_choices, 'null'), '{}');
  if jsonb_typeof(p_choices) <> 'object' then
    raise exception 'Choix invalides';
  end if;
  for g in select * from jsonb_array_elements(p_product.options) loop
    v_asked := coalesce(p_choices -> (g ->> 'name'), '[]');
    if jsonb_typeof(v_asked) <> 'array' then
      raise exception 'Choix invalides';
    end if;
    v_names := '[]';
    for c in select * from jsonb_array_elements(g -> 'choices') loop
      if v_asked @> jsonb_build_array(c ->> 'name') then
        v_names := v_names || jsonb_build_array(c ->> 'name');
        v_labels := v_labels || (c ->> 'name');
        v_extra := v_extra + (c ->> 'price_dzd')::integer;
      end if;
    end loop;
    -- Un choix retiré par la boutique depuis, un choix oublié ou deux tailles à la fois
    if jsonb_array_length(v_names) <> jsonb_array_length(v_asked)
       or (not (g ->> 'multiple')::boolean and jsonb_array_length(v_names) <> 1) then
      raise exception 'Refaites votre choix pour : %', p_product.name;
    end if;
    if v_names <> '[]' then
      v_choices := v_choices || jsonb_build_object(g ->> 'name', v_names);
    end if;
  end loop;
  if exists (
    select 1 from jsonb_object_keys(p_choices) k
    where not exists (select 1 from jsonb_array_elements(p_product.options) o where o ->> 'name' = k)
  ) then
    raise exception 'Refaites votre choix pour : %', p_product.name;
  end if;
  return jsonb_build_object('choices', v_choices, 'extra', v_extra,
    'label', case when cardinality(v_labels) > 0 then ' (' || array_to_string(v_labels, ', ') || ')' else '' end);
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Zone : distance maximum choisie par la boutique (vide = pas de limite)
-- ---------------------------------------------------------------------------
alter table public.shops add column max_distance_km integer check (max_distance_km between 1 and 200);
grant update (max_distance_km) on public.shops to authenticated;

-- Km estimés par la route : ligne droite + 30 %, comme lib/geo/distance.ts
create function private.delivery_km(p_lat1 double precision, p_lng1 double precision, p_lat2 double precision, p_lng2 double precision)
returns double precision language sql immutable set search_path = '' as $$
  select 1.3 * 2 * 6371 * asin(least(1, sqrt(
    sin(radians(p_lat2 - p_lat1) / 2) ^ 2
    + cos(radians(p_lat1)) * cos(radians(p_lat2)) * sin(radians(p_lng2 - p_lng1) / 2) ^ 2)));
$$;

revoke all on function private.check_product_options(), private.read_choices(public.products, jsonb),
  private.delivery_km(double precision, double precision, double precision, double precision) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Commande (0022), avec les choix et la zone
-- ---------------------------------------------------------------------------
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
  v_choices jsonb;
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
  if private.delivery_km(v_shop.lat, v_shop.lng, p_lat, p_lng) > v_shop.max_distance_km then
    raise exception 'Cette boutique ne livre pas aussi loin';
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

  -- Une ligne par produit et par choix ; prix relus en base (promotion en cours comprise)
  create temp table if not exists pg_temp.order_choice_lines (
    product_id uuid, choices jsonb, name text not null, price_dzd integer not null, quantity integer not null,
    primary key (product_id, choices)
  ) on commit drop;
  -- « where true » : PostgREST active safeupdate, qui refuse un DELETE sans WHERE
  delete from pg_temp.order_choice_lines where true;

  for v_item in select * from jsonb_array_elements(p_items) loop
    if coalesce(jsonb_typeof(v_item -> 'quantity'), '') <> 'number' then
      raise exception 'Quantité invalide';
    end if;
    v_qty := (v_item ->> 'quantity')::numeric;
    if v_qty <> trunc(v_qty) or v_qty < 1 or v_qty > 99 then
      raise exception 'Quantité invalide';
    end if;
    begin
      select * into v_product from public.products where id = (v_item ->> 'product_id')::uuid;
    exception when invalid_text_representation then
      raise exception 'Produit introuvable dans cette boutique';
    end;
    -- produit d'une autre boutique ou indisponible = refus
    if v_product.id is null or v_product.shop_id <> p_shop_id then
      raise exception 'Produit introuvable dans cette boutique';
    end if;
    if not v_product.is_available then
      raise exception 'Produit indisponible : %', v_product.name;
    end if;
    v_choices := private.read_choices(v_product, v_item -> 'choices');
    insert into pg_temp.order_choice_lines (product_id, choices, name, price_dzd, quantity)
    values (
      v_product.id, v_choices -> 'choices', v_product.name || (v_choices ->> 'label'),
      private.effective_price(v_product) + (v_choices ->> 'extra')::integer, v_qty::integer
    )
    on conflict (product_id, choices) do update set quantity = pg_temp.order_choice_lines.quantity + excluded.quantity;
  end loop;

  if exists (select 1 from pg_temp.order_choice_lines where quantity > 99) then
    raise exception 'Quantité invalide';
  end if;
  select sum(price_dzd * quantity) into v_subtotal from pg_temp.order_choice_lines;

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

  insert into public.order_items (order_id, product_id, product_name, unit_price_dzd, quantity, choices)
  select v_order.id, product_id, name, price_dzd, quantity, choices from pg_temp.order_choice_lines;

  -- Code à 4 chiffres tiré d'un UUID v4 (aléa cryptographique de Postgres)
  v_code := lpad(
    (('x' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))::bit(32)::bigint % 10000)::text,
    4, '0'
  );
  insert into public.delivery_codes (order_id, code) values (v_order.id, v_code);

  return v_order;
end;
$$;
