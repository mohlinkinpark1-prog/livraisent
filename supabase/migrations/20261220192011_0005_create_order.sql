-- Livraisent : création de commande atomique.
-- Tout est recalculé ici : le navigateur n'envoie que des identifiants de
-- produits et des quantités, jamais de prix ni de frais.

create function public.create_order(
  p_shop_id uuid,
  p_items jsonb,
  p_address text,
  p_lat double precision,
  p_lng double precision,
  p_notes text default null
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

  -- Articles
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Panier vide';
  end if;
  if jsonb_array_length(p_items) > 50 then
    raise exception 'Trop d''articles dans une seule commande';
  end if;

  -- Regroupe les doublons et valide les quantités dans une table temporaire
  create temp table if not exists pg_temp.order_lines (product_id uuid primary key, quantity integer not null) on commit drop;
  delete from pg_temp.order_lines;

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

  -- Frais et commission : platform_settings est la seule source de vérité
  select value::integer into v_fee from public.platform_settings where key = 'delivery_fee_dzd';
  select value::numeric into v_pct from public.platform_settings where key = 'platform_commission_pct';
  v_fee := coalesce(v_fee, 0);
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

revoke all on function public.create_order(uuid, jsonb, text, double precision, double precision, text) from public, anon;
grant execute on function public.create_order(uuid, jsonb, text, double precision, double precision, text) to authenticated;
