-- Livraisons libres avec achats (choix de Momo, 21/12/2026) : le client peut
-- demander au livreur d'acheter quelque chose (« va m'acheter ça au marché »).
-- Il fixe un budget maximum (plafonné par la plateforme). Le livreur avance
-- l'argent, photographie le ticket et saisit le montant réel avant de partir ;
-- à la livraison, le client paie achats + livraison en espèces.

alter table public.orders
  add column purchase_budget_dzd integer check (purchase_budget_dzd is null or purchase_budget_dzd > 0),
  add column purchase_amount_dzd integer check (purchase_amount_dzd is null or purchase_amount_dzd > 0),
  add column receipt_path text,
  add constraint orders_purchase_check check (
    (purchase_budget_dzd is null and purchase_amount_dzd is null and receipt_path is null)
    or (kind = 'errand' and purchase_budget_dzd is not null
        and (purchase_amount_dzd is null or purchase_amount_dzd <= purchase_budget_dzd)
        and ((purchase_amount_dzd is null) = (receipt_path is null)))
  );

-- Le sous-total d'une livraison libre est le montant des achats (0 sans achat)
alter table public.orders drop constraint orders_kind_fields_check;
alter table public.orders add constraint orders_kind_fields_check check (
  (kind = 'shop' and shop_id is not null)
  or (kind = 'errand' and shop_id is null and subtotal_dzd = coalesce(purchase_amount_dzd, 0)
      and pickup_address is not null and pickup_lat is not null and pickup_lng is not null
      and item_description is not null)
);

insert into public.platform_settings (key, value) values ('errand_purchase_max_dzd', '10000')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- Création : budget d'achat facultatif
-- ---------------------------------------------------------------------------
drop function public.create_errand(text, double precision, double precision, text, double precision, double precision, text, integer, text, text, text);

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
  p_notes text default null,
  p_purchase_budget_dzd integer default null
) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_order public.orders;
  v_code text;
  v_max integer;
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
  if p_purchase_budget_dzd is not null then
    v_max := coalesce((select value::integer from public.platform_settings where key = 'errand_purchase_max_dzd'), 10000);
    if p_purchase_budget_dzd < 1 or p_purchase_budget_dzd > v_max then
      raise exception 'Budget d''achat entre 1 et % DA', v_max;
    end if;
  end if;
  perform private.check_delivery_fee(p_delivery_fee_dzd);

  insert into public.orders (
    customer_id, shop_id, kind, status, ready_at,
    subtotal_dzd, delivery_fee_dzd, total_dzd,
    shop_amount_dzd, driver_amount_dzd, platform_amount_dzd,
    pickup_address, pickup_lat, pickup_lng, pickup_phone,
    delivery_address, delivery_lat, delivery_lng, recipient_phone,
    item_description, notes, purchase_budget_dzd
  ) values (
    v_uid, null, 'errand', 'ready', now(),
    0, p_delivery_fee_dzd, p_delivery_fee_dzd,
    0, p_delivery_fee_dzd, 0,
    trim(p_pickup_address), p_pickup_lat, p_pickup_lng, nullif(trim(p_pickup_phone), ''),
    trim(p_address), p_lat, p_lng, nullif(trim(p_recipient_phone), ''),
    trim(p_description), nullif(trim(p_notes), ''), p_purchase_budget_dzd
  ) returning * into v_order;

  v_code := lpad(
    (('x' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))::bit(32)::bigint % 10000)::text,
    4, '0'
  );
  insert into public.delivery_codes (order_id, code) values (v_order.id, v_code);

  return v_order;
end;
$$;
revoke all on function public.create_errand(text, double precision, double precision, text, double precision, double precision, text, integer, text, text, text, integer) from public, anon;
grant execute on function public.create_errand(text, double precision, double precision, text, double precision, double precision, text, integer, text, text, text, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Tickets de caisse : « {id de la commande}/ticket », privé
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('errand-receipts', 'errand-receipts', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Le livreur dépose le ticket de sa course tant qu'il n'est pas parti
create function private.can_upload_receipt(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.orders o
    where o.id::text = (storage.foldername(p_name))[1]
      and array_length(storage.foldername(p_name), 1) = 1
      and split_part(p_name, '/', 2) = 'ticket'
      and o.driver_id = auth.uid()
      and o.kind = 'errand' and o.purchase_budget_dzd is not null
      and o.status = 'assigned'
  );
$$;
revoke all on function private.can_upload_receipt(text) from public, anon;
grant execute on function private.can_upload_receipt(text) to authenticated;

-- Le client, le livreur et l'admin voient le ticket
create function private.can_read_receipt(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_admin() or exists (
    select 1 from public.orders o
    where o.id::text = (storage.foldername(p_name))[1]
      and auth.uid() in (o.customer_id, o.driver_id)
  );
$$;
revoke all on function private.can_read_receipt(text) from public, anon;
grant execute on function private.can_read_receipt(text) to authenticated;

create policy "tickets: lecture client, livreur, admin" on storage.objects
  for select to authenticated using (bucket_id = 'errand-receipts' and private.can_read_receipt(name));
create policy "tickets: dépôt par le livreur" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'errand-receipts' and private.can_upload_receipt(name));
create policy "tickets: remplacement par le livreur" on storage.objects
  for update to authenticated
  using (bucket_id = 'errand-receipts' and private.can_upload_receipt(name))
  with check (bucket_id = 'errand-receipts' and private.can_upload_receipt(name));

-- ---------------------------------------------------------------------------
-- Le livreur enregistre ses achats (montant + ticket) avant de partir
-- ---------------------------------------------------------------------------
create function public.record_errand_purchase(p_order_id uuid, p_amount_dzd integer)
returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  v_order public.orders := private.lock_driver_order(p_order_id);
  v_path text := p_order_id::text || '/ticket';
begin
  if v_order.kind <> 'errand' or v_order.purchase_budget_dzd is null then
    raise exception 'Cette course ne comporte pas d''achat';
  end if;
  if v_order.status <> 'assigned' then
    raise exception 'Les achats se saisissent avant de partir livrer';
  end if;
  if p_amount_dzd is null or p_amount_dzd < 1 then
    raise exception 'Montant des achats invalide';
  end if;
  if p_amount_dzd > v_order.purchase_budget_dzd then
    raise exception 'Le montant dépasse le budget du client (% DA)', v_order.purchase_budget_dzd;
  end if;
  if not exists (select 1 from storage.objects where bucket_id = 'errand-receipts' and name = v_path) then
    raise exception 'Ajoutez la photo du ticket de caisse';
  end if;

  -- Le livreur récupère ses achats et sa livraison en espèces auprès du client
  update public.orders
  set purchase_amount_dzd = p_amount_dzd,
      receipt_path = v_path,
      subtotal_dzd = p_amount_dzd,
      total_dzd = p_amount_dzd + delivery_fee_dzd,
      driver_amount_dzd = p_amount_dzd + delivery_fee_dzd
  where id = p_order_id
  returning * into v_order;
  return v_order;
end;
$$;
revoke all on function public.record_errand_purchase(uuid, integer) from public, anon;
grant execute on function public.record_errand_purchase(uuid, integer) to authenticated;

-- Pas de départ sans achats enregistrés
create or replace function public.mark_picked_up(p_order_id uuid) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  v_order public.orders := private.lock_driver_order(p_order_id);
begin
  if v_order.status <> 'assigned' then
    raise exception 'Cette course a déjà été récupérée';
  end if;
  if v_order.purchase_budget_dzd is not null and v_order.purchase_amount_dzd is null then
    raise exception 'Enregistrez d''abord le montant des achats et la photo du ticket';
  end if;
  update public.orders set status = 'picked_up', picked_up_at = now()
  where id = p_order_id
  returning * into v_order;
  return v_order;
end;
$$;
