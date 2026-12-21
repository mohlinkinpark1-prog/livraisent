-- Livraisons libres (demande de Momo, 21/12/2026) : un colis d'une adresse à une
-- autre, sans boutique. Le client paie seulement la livraison (prix proposé,
-- négociable comme les commandes). La course est tout de suite visible des
-- livreurs (statut « ready »), puis suit le même parcours qu'une commande.

alter table public.orders
  alter column shop_id drop not null,
  add column kind text not null default 'shop' check (kind in ('shop', 'errand')),
  add column pickup_address text,
  add column pickup_lat double precision check (pickup_lat between -90 and 90),
  add column pickup_lng double precision check (pickup_lng between -180 and 180),
  add column pickup_phone text check (pickup_phone is null or pickup_phone ~ '^0[5-7][0-9]{8}$'),
  add column recipient_phone text check (recipient_phone is null or recipient_phone ~ '^0[5-7][0-9]{8}$'),
  add column item_description text check (item_description is null or length(item_description) <= 300),
  add constraint orders_kind_fields_check check (
    (kind = 'shop' and shop_id is not null)
    or (kind = 'errand' and shop_id is null and subtotal_dzd = 0
        and pickup_address is not null and pickup_lat is not null and pickup_lng is not null
        and item_description is not null)
  );

create function public.create_errand(
  p_pickup_address text,
  p_pickup_lat double precision,
  p_pickup_lng double precision,
  p_address text,
  p_lat double precision,
  p_lng double precision,
  p_description text,
  p_delivery_fee_dzd integer,
  p_pickup_phone text default null,
  p_recipient_phone text default null,
  p_notes text default null
) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_order public.orders;
  v_code text;
begin
  if v_uid is null then
    raise exception 'Connexion requise';
  end if;
  if not exists (select 1 from public.profiles where id = v_uid and is_active) then
    raise exception 'Compte désactivé';
  end if;

  if coalesce(trim(p_pickup_address), '') = '' then
    raise exception 'Adresse de départ obligatoire';
  end if;
  if coalesce(trim(p_address), '') = '' then
    raise exception 'Adresse de livraison obligatoire';
  end if;
  if p_pickup_lat is null or p_pickup_lng is null
     or p_pickup_lat not between 18.9 and 37.2 or p_pickup_lng not between -8.7 and 12.0 then
    raise exception 'Adresse de départ hors de la zone de livraison';
  end if;
  if p_lat is null or p_lng is null
     or p_lat not between 18.9 and 37.2 or p_lng not between -8.7 and 12.0 then
    raise exception 'Adresse hors de la zone de livraison';
  end if;
  if coalesce(trim(p_description), '') = '' then
    raise exception 'Décrivez ce qu''il faut livrer';
  end if;
  if length(p_description) > 300 then
    raise exception 'Description trop longue (300 caractères maximum)';
  end if;
  if p_notes is not null and length(p_notes) > 500 then
    raise exception 'Indications trop longues (500 caractères maximum)';
  end if;
  if p_pickup_phone is not null and trim(p_pickup_phone) <> '' and trim(p_pickup_phone) !~ '^0[5-7][0-9]{8}$' then
    raise exception 'Téléphone au départ invalide (ex. 0555123456)';
  end if;
  if p_recipient_phone is not null and trim(p_recipient_phone) <> '' and trim(p_recipient_phone) !~ '^0[5-7][0-9]{8}$' then
    raise exception 'Téléphone du destinataire invalide (ex. 0555123456)';
  end if;
  perform private.check_delivery_fee(p_delivery_fee_dzd);

  insert into public.orders (
    customer_id, shop_id, kind, status, ready_at,
    subtotal_dzd, delivery_fee_dzd, total_dzd,
    shop_amount_dzd, driver_amount_dzd, platform_amount_dzd,
    pickup_address, pickup_lat, pickup_lng, pickup_phone,
    delivery_address, delivery_lat, delivery_lng, recipient_phone,
    item_description, notes
  ) values (
    v_uid, null, 'errand', 'ready', now(),
    0, p_delivery_fee_dzd, p_delivery_fee_dzd,
    0, p_delivery_fee_dzd, 0,
    trim(p_pickup_address), p_pickup_lat, p_pickup_lng, nullif(trim(p_pickup_phone), ''),
    trim(p_address), p_lat, p_lng, nullif(trim(p_recipient_phone), ''),
    trim(p_description), nullif(trim(p_notes), '')
  ) returning * into v_order;

  -- Code à 4 chiffres tiré d'un UUID v4 : le destinataire le donne au livreur
  v_code := lpad(
    (('x' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))::bit(32)::bigint % 10000)::text,
    4, '0'
  );
  insert into public.delivery_codes (order_id, code) values (v_order.id, v_code);

  return v_order;
end;
$$;

revoke all on function public.create_errand(text, double precision, double precision, text, double precision, double precision, text, integer, text, text, text) from public, anon;
grant execute on function public.create_errand(text, double precision, double precision, text, double precision, double precision, text, integer, text, text, text) to authenticated;

-- Le client annule sa livraison libre tant qu'aucun livreur ne l'a prise
create function public.customer_cancel_errand(p_order_id uuid)
returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  v_order public.orders;
begin
  update public.orders
  set status = 'cancelled', cancelled_by = 'client', cancelled_at = now(),
      cancel_reason = 'Annulée par le client'
  where id = p_order_id and customer_id = auth.uid() and kind = 'errand'
    and status = 'ready' and driver_id is null
  returning * into v_order;
  if not found then
    raise exception 'Annulation impossible : un livreur a peut-être déjà pris la course';
  end if;
  return v_order;
end;
$$;
revoke all on function public.customer_cancel_errand(uuid) from public, anon;
grant execute on function public.customer_cancel_errand(uuid) to authenticated;
