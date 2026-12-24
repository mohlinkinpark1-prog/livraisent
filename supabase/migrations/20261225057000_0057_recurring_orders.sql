-- Commande qui se répète, comme le pain chaque matin (demande de Momo, 24/12/2026).
-- Le client part d'une commande déjà passée et choisit les jours et l'heure d'envoi à la
-- boutique. À l'heure dite, la commande est créée comme s'il la passait lui-même : mêmes
-- règles (create_order), prix du jour, et la boutique l'accepte ou non.

-- customer_id vise auth.users, comme les favoris (0039)
create table public.recurring_orders (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references auth.users (id) on delete cascade,
  shop_id uuid not null references public.shops (id) on delete cascade,
  items jsonb not null,                 -- [{"product_id": …, "quantity": 2, "choices": {…}}]
  summary text not null,                -- « 2 × Baguette, 1 × Lait »
  address text not null,
  lat double precision not null,
  lng double precision not null,
  notes text,
  landmark text,
  photo_path text,
  delivery_fee_dzd integer not null,
  days smallint[] not null,             -- 1 = lundi … 7 = dimanche
  at_time time not null,                -- heure d'Alger
  is_active boolean not null default true,
  next_run_at timestamptz not null,
  last_order_id uuid references public.orders (id) on delete set null,
  last_error text,                      -- pourquoi la dernière n'est pas partie
  failures integer not null default 0,
  to_notify boolean not null default false,
  created_at timestamptz not null default now()
);
create index recurring_orders_customer_idx on public.recurring_orders (customer_id);
create index recurring_orders_due_idx on public.recurring_orders (next_run_at) where is_active;
alter table public.recurring_orders enable row level security;
revoke all on public.recurring_orders from anon, authenticated;
grant select, delete on public.recurring_orders to authenticated;
create policy "commandes répétées: les siennes" on public.recurring_orders
  for select to authenticated using (customer_id = (select auth.uid()));
create policy "commandes répétées: supprimer les siennes" on public.recurring_orders
  for delete to authenticated using (customer_id = (select auth.uid()));

-- Prochain passage, strictement après p_after
create function private.next_recurring_run(p_days smallint[], p_time time, p_after timestamptz) returns timestamptz
language sql stable set search_path = '' as $$
  select min(run) from (
    select ((p_after at time zone 'Africa/Algiers')::date + d + p_time) at time zone 'Africa/Algiers' as run
    from generate_series(0, 7) d
  ) r
  where run > p_after and extract(isodow from run at time zone 'Africa/Algiers')::smallint = any (p_days);
$$;

create function private.check_recurring_days(p_days integer[], p_time time) returns smallint[]
language plpgsql immutable set search_path = '' as $$
declare
  v_days smallint[] := (select array_agg(distinct d order by d) from unnest(p_days) d where d between 1 and 7);
begin
  if v_days is null then
    raise exception 'Choisissez au moins un jour';
  end if;
  if p_time is null then
    raise exception 'Choisissez l''heure';
  end if;
  return v_days;
end;
$$;

create function public.repeat_order(p_order_id uuid, p_days integer[], p_time time) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_order public.orders;
  v_days smallint[] := private.check_recurring_days(p_days, p_time);
  v_id uuid;
begin
  select * into v_order from public.orders
  where id = p_order_id and customer_id = v_uid and kind = 'shop' and status not in ('failed', 'cancelled');
  if not found then
    raise exception 'Commande introuvable';
  end if;
  -- Un compte et un numéro : la boutique prépare sans que personne n'ait appuyé sur « Commander »
  if private.is_guest(v_uid) or not exists (select 1 from public.profiles where id = v_uid and is_active and phone is not null) then
    raise exception 'Créez un compte avec votre numéro pour répéter une commande';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('recurring:' || v_uid::text, 0));
  if (select count(*) from public.recurring_orders where customer_id = v_uid) >= 5 then
    raise exception 'Cinq commandes répétées maximum : supprimez-en une';
  end if;
  if not exists (select 1 from public.order_items where order_id = p_order_id)
     or exists (select 1 from public.order_items where order_id = p_order_id and product_id is null) then
    raise exception 'Un produit de cette commande n''existe plus';
  end if;
  insert into public.recurring_orders (
    customer_id, shop_id, items, summary, address, lat, lng, notes, landmark, photo_path,
    delivery_fee_dzd, days, at_time, next_run_at
  )
  select v_uid, v_order.shop_id, i.items, i.summary, v_order.delivery_address, v_order.delivery_lat, v_order.delivery_lng,
    v_order.notes, pl.landmark, pl.photo_path, v_order.delivery_fee_dzd, v_days, p_time,
    private.next_recurring_run(v_days, p_time, now())
  from (
    select jsonb_agg(jsonb_build_object('product_id', product_id, 'quantity', quantity, 'choices', choices)) as items,
      string_agg(quantity || ' × ' || product_name, ', ' order by product_name) as summary
    from public.order_items where order_id = p_order_id
  ) i
  left join public.order_places pl on pl.order_id = p_order_id
  returning id into v_id;
  return v_id;
end;
$$;

-- Changer les jours et l'heure, mettre en pause ou reprendre
create function public.update_recurring_order(p_id uuid, p_days integer[], p_time time, p_active boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_days smallint[] := private.check_recurring_days(p_days, p_time);
begin
  update public.recurring_orders
  set days = v_days, at_time = p_time, is_active = coalesce(p_active, false),
      next_run_at = private.next_recurring_run(v_days, p_time, now()),
      failures = 0, last_error = case when p_active then null else last_error end
  where id = p_id and customer_id = auth.uid();
  if not found then
    raise exception 'Commande introuvable';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Envoi, chaque minute
-- ---------------------------------------------------------------------------
create function private.run_recurring_orders() returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.recurring_orders;
  v_order public.orders;
  v_last public.order_status;
  v_error text;
begin
  for r in
    select * from public.recurring_orders where is_active and next_run_at <= now()
    order by next_run_at limit 100 for update skip locked
  loop
    v_error := null;
    v_order := null;
    v_last := (select status from public.orders where id = r.last_order_id);
    begin
      if r.next_run_at < now() - interval '1 hour' then
        raise exception 'Elle n''a pas pu partir à l''heure prévue';
      end if;
      if v_last not in ('delivered', 'failed', 'cancelled') then
        raise exception 'Votre commande précédente n''est pas terminée';
      end if;
      -- Livraison impossible la dernière fois : le client reprend lui-même
      if v_last = 'failed' then
        raise exception 'La dernière livraison n''a pas pu se faire';
      end if;
      -- create_order s'exécute au nom du client, avec toutes ses vérifications
      perform set_config('request.jwt.claims', json_build_object('sub', r.customer_id, 'role', 'authenticated')::text, true);
      v_order := public.create_order(
        p_shop_id => r.shop_id, p_items => r.items, p_address => r.address, p_lat => r.lat, p_lng => r.lng,
        p_notes => r.notes, p_delivery_fee_dzd => r.delivery_fee_dzd);
      if r.landmark is not null or r.photo_path is not null then
        insert into public.order_places (order_id, landmark, photo_path) values (v_order.id, r.landmark, r.photo_path);
      end if;
    exception when others then
      v_order := null;
      v_error := case when sqlstate = 'P0001' then sqlerrm else 'Elle n''a pas pu partir' end;
    end;
    perform set_config('request.jwt.claims', '', true);

    update public.recurring_orders
    set next_run_at = private.next_recurring_run(days, at_time, now()),
        last_order_id = coalesce(v_order.id, last_order_id),
        last_error = v_error,
        failures = case when v_error is null then 0 else failures + 1 end,
        -- Trois échecs de suite, ou un client introuvable : on arrête, il reprendra quand il veut
        is_active = v_error is null or (failures < 2 and v_last is distinct from 'failed'),
        to_notify = true
    where id = r.id;
  end loop;
end;
$$;

-- Reprendre après un arrêt oublie la dernière commande, sinon « livraison impossible » la rebloquerait
create function private.forget_failed_run() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.last_order_id := null;
  return new;
end;
$$;
create trigger recurring_orders_resume before update of is_active on public.recurring_orders
  for each row when (new.is_active and not old.is_active) execute function private.forget_failed_run();

-- L'app prévient la boutique et le client, une seule fois
create function public.claim_recurring_notices()
returns table (customer_id uuid, order_id uuid, error text, paused boolean)
language sql security definer set search_path = '' as $$
  update public.recurring_orders
  set to_notify = false
  where to_notify
  returning customer_id, case when last_error is null then last_order_id end, last_error, not is_active;
$$;

create function private.run_recurring_tick() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.run_recurring_orders();
  if exists (select 1 from public.recurring_orders where to_notify) then
    perform net.http_post(
      url := (select value from public.platform_settings where key = 'app_url') || '/api/cron/commandes-repetees',
      body := '{}'::jsonb,
      headers := '{"Content-Type": "application/json"}'::jsonb
    );
  end if;
end;
$$;

revoke all on function private.next_recurring_run(smallint[], time, timestamptz), private.check_recurring_days(integer[], time),
  private.run_recurring_orders(), private.run_recurring_tick(), private.forget_failed_run() from public, anon, authenticated;
revoke all on function public.repeat_order(uuid, integer[], time), public.update_recurring_order(uuid, integer[], time, boolean) from public, anon;
grant execute on function public.repeat_order(uuid, integer[], time), public.update_recurring_order(uuid, integer[], time, boolean) to authenticated;
revoke all on function public.claim_recurring_notices() from public, anon, authenticated;
grant execute on function public.claim_recurring_notices() to service_role;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') and exists (select 1 from pg_extension where extname = 'pg_net') then
    perform cron.schedule('wassalli-recurring-orders', '* * * * *', 'select private.run_recurring_tick()');
  end if;
end;
$$;

-- Compte vidé (0039) : ses commandes répétées s'arrêtent
create or replace function private.forget_places() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.order_places pl using public.orders o where o.id = pl.order_id and o.customer_id = new.id;
  delete from public.recurring_orders where customer_id = new.id;
  return null;
end;
$$;

-- Ménage des photos (0056) : garder celles des commandes répétées
create or replace function public.photos_to_purge() returns table (bucket text, path text)
language sql stable security definer set search_path = '' as $$
  select s.bucket_id, s.name from storage.objects s
  where s.bucket_id = 'door-photos' and s.created_at < now() - interval '1 day'
    and not exists (select 1 from public.saved_addresses a where a.photo_path = s.name)
    and not exists (select 1 from public.recurring_orders r where r.photo_path = s.name)
    and not exists (
      select 1 from public.order_places pl join public.orders o on o.id = pl.order_id
      where pl.photo_path = s.name and o.status not in ('delivered', 'failed', 'cancelled'))
  union all
  select s.bucket_id, s.name from storage.objects s
  where s.bucket_id = 'delivery-photos' and s.created_at < now() - interval '90 days'
  limit 500;
$$;
