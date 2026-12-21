-- Import d'une liste de produits par la boutique (demande de Momo, 21/12/2026) :
-- depuis une sauvegarde Wassalli (export), un tableur (CSV) ou un autre logiciel.
-- Sans conflit : tout passe ou rien ne change (une seule transaction), les
-- produits sont reconnus par leur nom (casse, accents et espaces ignorés), un
-- produit existant est mis à jour au lieu d'être créé en double, et un nom
-- présent plusieurs fois dans la boutique n'est jamais deviné : il est ignoré.

create extension if not exists unaccent with schema extensions;

-- Clé de rapprochement d'un nom : minuscules, sans accents, espaces réduits
create function private.product_key(p_name text) returns text
language sql stable set search_path = '' as $$
  select regexp_replace(lower(extensions.unaccent(trim(coalesce(p_name, '')))), '\s+', ' ', 'g');
$$;

-- p_items : [{ "name", "price_dzd", "description"?, "is_available"?, "image_url"? }]
-- p_update_existing : true = met à jour les produits déjà présents, false = n'y touche pas
create function public.import_products(p_items jsonb, p_update_existing boolean default true)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_shop public.shops;
  v_item jsonb;
  v_idx integer := 0;
  v_name text;
  v_key text;
  v_price integer;
  v_desc text;
  v_avail boolean;
  v_image text;
  v_matches integer;
  v_product public.products;
  v_seen text[] := '{}';
  v_created integer := 0;
  v_updated integer := 0;
  v_unchanged integer := 0;
  v_skipped jsonb := '[]'::jsonb;
  v_storage_prefix text;
begin
  if v_uid is null then
    raise exception 'Connexion requise';
  end if;
  select * into v_shop from public.shops where owner_id = v_uid;
  if not found then
    raise exception 'Boutique introuvable';
  end if;
  if not v_shop.is_active then
    raise exception 'Boutique désactivée';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Le fichier ne contient aucun produit';
  end if;
  if jsonb_array_length(p_items) > 1000 then
    raise exception 'Trop de produits (1000 maximum par import)';
  end if;
  if (select count(*) from public.products where shop_id = v_shop.id) + jsonb_array_length(p_items) > 5000 then
    raise exception 'Catalogue trop grand (5000 produits maximum)';
  end if;

  -- Photos : seulement celles déjà hébergées par Wassalli dans le dossier de la boutique
  v_storage_prefix := '/storage/v1/object/public/products/' || v_shop.id::text || '/';

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_idx := v_idx + 1;
    if jsonb_typeof(v_item) <> 'object' then
      v_skipped := v_skipped || jsonb_build_object('line', v_idx, 'reason', 'Ligne illisible');
      continue;
    end if;

    v_name := regexp_replace(trim(coalesce(v_item ->> 'name', '')), '\s+', ' ', 'g');
    v_key := private.product_key(v_name);
    if v_name = '' then
      v_skipped := v_skipped || jsonb_build_object('line', v_idx, 'reason', 'Nom manquant');
      continue;
    end if;
    if length(v_name) > 120 then
      v_skipped := v_skipped || jsonb_build_object('line', v_idx, 'name', left(v_name, 40), 'reason', 'Nom trop long');
      continue;
    end if;
    if v_key = any (v_seen) then
      v_skipped := v_skipped || jsonb_build_object('line', v_idx, 'name', v_name, 'reason', 'Déjà présent plus haut dans le fichier');
      continue;
    end if;

    if jsonb_typeof(v_item -> 'price_dzd') <> 'number'
       or (v_item ->> 'price_dzd')::numeric <> trunc((v_item ->> 'price_dzd')::numeric)
       or (v_item ->> 'price_dzd')::numeric not between 1 and 1000000 then
      v_skipped := v_skipped || jsonb_build_object('line', v_idx, 'name', v_name, 'reason', 'Prix invalide');
      continue;
    end if;
    v_price := (v_item ->> 'price_dzd')::integer;

    v_desc := nullif(trim(coalesce(v_item ->> 'description', '')), '');
    if v_desc is not null and length(v_desc) > 500 then
      v_skipped := v_skipped || jsonb_build_object('line', v_idx, 'name', v_name, 'reason', 'Description trop longue');
      continue;
    end if;

    v_avail := case when jsonb_typeof(v_item -> 'is_available') = 'boolean'
                    then (v_item ->> 'is_available')::boolean end; -- null : non précisé

    v_image := nullif(trim(coalesce(v_item ->> 'image_url', '')), '');
    if v_image is not null and (v_image !~ '^https://' or position(v_storage_prefix in v_image) = 0) then
      v_image := null;
    end if;

    v_seen := v_seen || v_key;

    select count(*) into v_matches from public.products
    where shop_id = v_shop.id and private.product_key(name) = v_key;

    if v_matches > 1 then
      v_skipped := v_skipped || jsonb_build_object('line', v_idx, 'name', v_name,
        'reason', 'Plusieurs produits portent déjà ce nom dans la boutique');
      continue;
    end if;

    if v_matches = 0 then
      insert into public.products (shop_id, name, description, price_dzd, is_available, image_url)
      values (v_shop.id, v_name, v_desc, v_price, coalesce(v_avail, true), v_image);
      v_created := v_created + 1;
      continue;
    end if;

    if not p_update_existing then
      v_unchanged := v_unchanged + 1;
      continue;
    end if;

    select * into v_product from public.products
    where shop_id = v_shop.id and private.product_key(name) = v_key
    for update;

    if v_product.price_dzd = v_price
       and v_product.description is not distinct from coalesce(v_desc, v_product.description)
       and v_product.is_available = coalesce(v_avail, v_product.is_available)
       and v_product.image_url is not distinct from coalesce(v_image, v_product.image_url) then
      v_unchanged := v_unchanged + 1;
      continue;
    end if;

    -- Une promo plus chère que le nouveau prix n'a plus de sens : elle s'arrête
    update public.products
    set price_dzd = v_price,
        description = coalesce(v_desc, description),
        is_available = coalesce(v_avail, is_available),
        image_url = coalesce(v_image, image_url),
        promo_price_dzd = case when promo_price_dzd >= v_price then null else promo_price_dzd end,
        promo_ends_at = case when promo_price_dzd >= v_price then null else promo_ends_at end
    where id = v_product.id;
    v_updated := v_updated + 1;
  end loop;

  return jsonb_build_object(
    'created', v_created,
    'updated', v_updated,
    'unchanged', v_unchanged,
    'skipped', v_skipped
  );
end;
$$;
revoke all on function public.import_products(jsonb, boolean) from public, anon;
grant execute on function public.import_products(jsonb, boolean) to authenticated;
