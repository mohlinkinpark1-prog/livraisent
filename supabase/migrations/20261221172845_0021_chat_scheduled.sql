-- Messagerie client ↔ livreur et livraisons libres programmées (choix de Momo, 21/12/2026).

-- ---------------------------------------------------------------------------
-- 1. Messagerie : le client et le livreur d'une course s'écrivent pendant
--    qu'elle est en cours (attribuée ou récupérée). Lecture : les deux, l'admin.
-- ---------------------------------------------------------------------------
create table public.order_messages (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (length(body) between 1 and 500),
  created_at timestamptz not null default now()
);
create index order_messages_order_idx on public.order_messages (order_id, created_at);
alter table public.order_messages enable row level security;
revoke insert, update, delete on public.order_messages from anon, authenticated;

create function private.is_order_party(p_order_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.orders o
    where o.id = p_order_id and auth.uid() in (o.customer_id, o.driver_id)
  );
$$;
revoke all on function private.is_order_party(uuid) from public, anon;
grant execute on function private.is_order_party(uuid) to authenticated;

create policy "messages: lecture client, livreur, admin" on public.order_messages
  for select to authenticated using (private.is_order_party(order_id) or private.is_admin());

-- Envoi : seulement par le client ou le livreur, course en cours
create function public.send_order_message(p_order_id uuid, p_body text)
returns public.order_messages
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_order public.orders;
  v_body text := trim(coalesce(p_body, ''));
  v_msg public.order_messages;
begin
  if v_uid is null then
    raise exception 'Connexion requise';
  end if;
  select * into v_order from public.orders where id = p_order_id;
  if not found or v_uid not in (v_order.customer_id, coalesce(v_order.driver_id, v_order.customer_id)) then
    raise exception 'Commande introuvable';
  end if;
  if v_order.driver_id is null or v_order.status not in ('assigned', 'picked_up') then
    raise exception 'La messagerie est ouverte pendant la course';
  end if;
  if v_body = '' then
    raise exception 'Écrivez un message';
  end if;
  if length(v_body) > 500 then
    raise exception 'Message trop long (500 caractères maximum)';
  end if;
  if (select count(*) from public.order_messages
      where order_id = p_order_id and sender_id = v_uid and created_at > now() - interval '1 minute') >= 10 then
    raise exception 'Trop de messages, patientez une minute';
  end if;

  insert into public.order_messages (order_id, sender_id, body)
  values (p_order_id, v_uid, v_body)
  returning * into v_msg;
  return v_msg;
end;
$$;
revoke all on function public.send_order_message(uuid, text) from public, anon;
grant execute on function public.send_order_message(uuid, text) to authenticated;

alter publication supabase_realtime add table public.order_messages;

-- ---------------------------------------------------------------------------
-- 2. Livraisons libres programmées : le client choisit l'heure (entre 45 min
--    et 7 jours). La course s'ouvre aux livreurs 30 min avant (ready_at) ;
--    les relances et l'annulation automatique partent de là.
-- ---------------------------------------------------------------------------
alter table public.orders
  add column scheduled_for timestamptz,
  add column scheduled_opened_at timestamptz;

insert into public.platform_settings (key, value) values ('scheduled_open_minutes', '30')
on conflict (key) do nothing;

-- Une course programmée ne peut pas être prise ni négociée avant son ouverture
create function private.guard_scheduled_assignment() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.driver_id is null and new.driver_id is not null and old.ready_at > now() then
    raise exception 'Course programmée : elle n''est pas encore ouverte';
  end if;
  return new;
end;
$$;
create trigger orders_guard_scheduled
  before update of driver_id on public.orders
  for each row execute function private.guard_scheduled_assignment();

create function private.guard_scheduled_counter_offer() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.orders where id = new.order_id and ready_at > now()) then
    raise exception 'Course programmée : elle n''est pas encore ouverte';
  end if;
  return new;
end;
$$;
create trigger fee_counter_offers_guard_scheduled
  before insert on public.fee_counter_offers
  for each row execute function private.guard_scheduled_counter_offer();

drop function public.create_errand(text, double precision, double precision, text, double precision, double precision, text, integer, text, text, text, integer);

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
  p_purchase_budget_dzd integer default null,
  p_scheduled_for timestamptz default null
) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_order public.orders;
  v_code text;
  v_max integer;
  v_ready_at timestamptz := now();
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
  if p_scheduled_for is not null then
    if p_scheduled_for < now() + interval '45 minutes' then
      raise exception 'Programmez au moins 45 minutes à l''avance';
    end if;
    if p_scheduled_for > now() + interval '7 days' then
      raise exception 'Programmez au plus 7 jours à l''avance';
    end if;
    v_ready_at := p_scheduled_for - make_interval(mins =>
      coalesce((select value::integer from public.platform_settings where key = 'scheduled_open_minutes'), 30));
  end if;
  perform private.check_delivery_fee(p_delivery_fee_dzd);

  insert into public.orders (
    customer_id, shop_id, kind, status, ready_at,
    subtotal_dzd, delivery_fee_dzd, total_dzd,
    shop_amount_dzd, driver_amount_dzd, platform_amount_dzd,
    pickup_address, pickup_lat, pickup_lng, pickup_phone,
    delivery_address, delivery_lat, delivery_lng, recipient_phone,
    item_description, notes, purchase_budget_dzd, scheduled_for
  ) values (
    v_uid, null, 'errand', 'ready', v_ready_at,
    0, p_delivery_fee_dzd, p_delivery_fee_dzd,
    0, p_delivery_fee_dzd, 0,
    trim(p_pickup_address), p_pickup_lat, p_pickup_lng, nullif(trim(p_pickup_phone), ''),
    trim(p_address), p_lat, p_lng, nullif(trim(p_recipient_phone), ''),
    trim(p_description), nullif(trim(p_notes), ''), p_purchase_budget_dzd, p_scheduled_for
  ) returning * into v_order;

  v_code := lpad(
    (('x' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))::bit(32)::bigint % 10000)::text,
    4, '0'
  );
  insert into public.delivery_codes (order_id, code) values (v_order.id, v_code);

  return v_order;
end;
$$;
revoke all on function public.create_errand(text, double precision, double precision, text, double precision, double precision, text, integer, text, text, text, integer, timestamptz) from public, anon;
grant execute on function public.create_errand(text, double precision, double precision, text, double precision, double precision, text, integer, text, text, text, integer, timestamptz) to authenticated;

-- À l'ouverture d'une course programmée, la tâche planifiée prévient les livreurs
alter table public.order_timeout_events drop constraint order_timeout_events_kind_check;
alter table public.order_timeout_events add constraint order_timeout_events_kind_check
  check (kind in ('ready', 'reminder', 'expired'));

create or replace function private.process_order_timeouts() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_remind interval := make_interval(mins => coalesce((select value::int from public.platform_settings where key = 'course_reminder_minutes'), 10));
  v_expire interval := make_interval(mins => coalesce((select value::int from public.platform_settings where key = 'course_expire_minutes'), 30));
begin
  with opened as (
    update public.orders
    set scheduled_opened_at = now()
    where status = 'ready' and driver_id is null and scheduled_for is not null
      and scheduled_opened_at is null and ready_at <= now()
    returning id
  )
  insert into public.order_timeout_events (order_id, kind)
  select id, 'ready' from opened;

  with expired as (
    update public.orders
    set status = 'cancelled',
        cancelled_at = now(),
        cancel_reason = 'Aucun livreur n''a pris la course à temps'
    where status = 'ready' and driver_id is null
      and coalesce(ready_at, created_at) < now() - v_expire
    returning id
  )
  insert into public.order_timeout_events (order_id, kind)
  select id, 'expired' from expired;

  with reminded as (
    update public.orders
    set renotified_at = now()
    where status = 'ready' and driver_id is null and renotified_at is null
      and coalesce(ready_at, created_at) < now() - v_remind
    returning id
  )
  insert into public.order_timeout_events (order_id, kind)
  select id, 'reminder' from reminded;
end;
$$;
revoke all on function private.process_order_timeouts() from public, anon, authenticated;
