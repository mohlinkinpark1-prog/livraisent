-- Deux courses sur le même trajet (demande de Momo, 24/12/2026).
-- Un livreur déjà en course peut en prendre une deuxième, seulement si aucun des deux
-- clients n'y perd plus de 2 km de détour. Deux au plus. Les courses avec achats et les
-- courses programmées restent seules : elles prennent du temps ou ont une heure à tenir.
insert into public.platform_settings (key, value) values ('second_course_max_detour_km', '2')
on conflict (key) do nothing;

alter table public.orders add column shared_course boolean not null default false;

-- Km ajoutés à la tournée par la deuxième course ; null si elle n'est pas sur le trajet.
create function private.second_course_km(p_driver uuid, p_first uuid, p_second uuid) returns double precision
language plpgsql stable security definer set search_path = '' as $$
declare
  a public.orders;
  b public.orders;
  v_max double precision := coalesce((select value::double precision from public.platform_settings where key = 'second_course_max_detour_km'), 2);
  v_lat jsonb;
  v_lng jsonb;
  v_seq text[];
  v_stop text;
  v_prev text;
  v_km double precision;
  v_to_d1 double precision;
  v_at_p2 double precision;
  v_at_d2 double precision;
  v_base double precision;
  v_own double precision;
  v_best double precision;
begin
  select * into a from public.orders where id = p_first;
  select * into b from public.orders where id = p_second;
  if a.id is null or b.id is null or a.purchase_budget_dzd is not null or b.purchase_budget_dzd is not null
     or a.scheduled_for is not null or b.scheduled_for is not null then
    return null;
  end if;

  -- S : le livreur (position récente), P : retraits, D : livraisons
  select jsonb_build_object('S', d.current_lat, 'P1', coalesce(sa.lat, a.pickup_lat), 'P2', coalesce(sb.lat, b.pickup_lat), 'D1', a.delivery_lat, 'D2', b.delivery_lat),
         jsonb_build_object('S', d.current_lng, 'P1', coalesce(sa.lng, a.pickup_lng), 'P2', coalesce(sb.lng, b.pickup_lng), 'D1', a.delivery_lng, 'D2', b.delivery_lng)
  into v_lat, v_lng
  from (select p.current_lat, p.current_lng from (select 1) one
        left join public.driver_profiles p on p.id = p_driver and p.last_seen_at > now() - interval '10 minutes') d
  left join public.shops sa on sa.id = a.shop_id
  left join public.shops sb on sb.id = b.shop_id;
  if v_lat ->> 'S' is null then
    -- Position inconnue : on part du premier retrait. Après lui, impossible de juger.
    if a.status <> 'assigned' then
      return null;
    end if;
    v_lat := v_lat || jsonb_build_object('S', v_lat -> 'P1');
    v_lng := v_lng || jsonb_build_object('S', v_lng -> 'P1');
  end if;

  foreach v_seq slice 1 in array array[
    ['S', 'P1', 'D1', '', ''],          -- la première course seule, pour comparer
    ['S', 'P1', 'P2', 'D1', 'D2'],
    ['S', 'P1', 'P2', 'D2', 'D1'],
    ['S', 'P2', 'P1', 'D1', 'D2'],
    ['S', 'P2', 'P1', 'D2', 'D1']
  ] loop
    v_km := 0;
    v_prev := 'S';
    foreach v_stop in array v_seq loop
      continue when v_stop in ('S', '') or (v_stop = 'P1' and a.status = 'picked_up');
      v_km := v_km + private.delivery_km((v_lat ->> v_prev)::double precision, (v_lng ->> v_prev)::double precision,
                                         (v_lat ->> v_stop)::double precision, (v_lng ->> v_stop)::double precision);
      v_prev := v_stop;
      if v_stop = 'D1' then v_to_d1 := v_km; end if;
      if v_stop = 'P2' then v_at_p2 := v_km; end if;
      if v_stop = 'D2' then v_at_d2 := v_km; end if;
    end loop;
    if v_base is null then
      v_base := v_km;
      v_own := private.delivery_km((v_lat ->> 'P2')::double precision, (v_lng ->> 'P2')::double precision, b.delivery_lat, b.delivery_lng);
    elsif v_to_d1 - v_base <= v_max and (v_at_d2 - v_at_p2) - v_own <= v_max then
      v_best := least(v_best, v_km - v_base);
    end if;
  end loop;
  return v_best;
end;
$$;

-- Refuse une course de trop ; verrou sur le livreur contre deux acceptations simultanées
create function private.check_second_course(p_driver uuid, p_order_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_active uuid[];
begin
  perform 1 from public.driver_profiles where id = p_driver for update;
  v_active := array(
    select id from public.orders
    where driver_id = p_driver and status in ('assigned', 'picked_up') and id <> p_order_id);
  if cardinality(v_active) = 0 then
    return;
  end if;
  if cardinality(v_active) > 1 or private.second_course_km(p_driver, v_active[1], p_order_id) is null then
    raise exception 'Terminez d''abord votre course en cours';
  end if;
end;
$$;

-- Le contrôle de 0064 reste : jamais sa propre commande, un seul livreur à la fois au même
-- instant. Seule la règle « une course à la fois » laisse passer une deuxième sur le trajet.
create or replace function private.guard_driver_assignment() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if private.same_person(new.driver_id, new.customer_id) then
    raise exception 'Vous ne pouvez pas livrer votre propre commande';
  end if;
  begin
    perform private.check_second_course(new.driver_id, new.id);
  exception when raise_exception then
    if auth.uid() is distinct from new.driver_id then
      raise exception 'Ce livreur n''est plus disponible'; -- vu par le client (contre-offre)
    end if;
    raise;
  end;
  return new;
end;
$$;

create function private.guard_second_counter_offer() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_second_course(new.driver_id, new.order_id);
  return new;
end;
$$;
create trigger fee_counter_offers_guard_second before insert on public.fee_counter_offers
  for each row execute function private.guard_second_counter_offer();

-- 0008, sans « une course à la fois » : guard_driver_assignment décide
create or replace function public.driver_accept_order(p_order_id uuid) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_order public.orders;
begin
  if v_uid is null then
    raise exception 'Connexion requise';
  end if;
  if not exists (
    select 1
    from public.profiles p
    join public.driver_profiles d on d.id = p.id
    where p.id = v_uid and p.role = 'livreur' and p.is_active and d.is_active
  ) then
    raise exception 'Réservé aux livreurs';
  end if;
  if not exists (select 1 from public.driver_profiles where id = v_uid and is_online) then
    raise exception 'Passez en ligne pour accepter une course';
  end if;

  update public.orders
  set driver_id = v_uid, status = 'assigned', assigned_at = now()
  where id = p_order_id and driver_id is null and status = 'ready'
  returning * into v_order;
  if not found then
    raise exception 'Course déjà prise';
  end if;
  return v_order;
end;
$$;

-- 0018, sans « une course à la fois »
create or replace function private.assert_driver_available(p_driver uuid) returns void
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
  if not exists (select 1 from public.driver_profiles where id = p_driver and verification_status = 'approved') then
    raise exception 'Votre compte livreur doit être vérifié avant votre première course';
  end if;
  if not exists (select 1 from public.driver_profiles where id = p_driver and is_online) then
    raise exception 'Passez en ligne pour accepter une course';
  end if;
end;
$$;

-- Les courses ouvertes que le livreur peut ajouter à celle en cours
create function public.my_second_courses() returns table (order_id uuid, extra_km double precision)
language sql stable security definer set search_path = '' as $$
  with mine as (
    select array_agg(id) as ids from public.orders where driver_id = auth.uid() and status in ('assigned', 'picked_up')
  )
  select c.id, c.km from (
    select o.id, private.second_course_km(auth.uid(), mine.ids[1], o.id) as km
    from mine, public.orders o
    where cardinality(mine.ids) = 1 and private.is_active_driver()
      and o.status = 'ready' and o.driver_id is null and o.ready_at <= now()
      and not private.same_person(auth.uid(), o.customer_id)
    order by o.ready_at limit 50
  ) c
  where c.km is not null;
$$;

-- ---------------------------------------------------------------------------
-- Le client sait que son livreur fait deux courses
-- ---------------------------------------------------------------------------
create function private.mark_shared_courses() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_driver uuid := coalesce(new.driver_id, old.driver_id);
  v_shared boolean := (select count(*) > 1 from public.orders where driver_id = v_driver and status in ('assigned', 'picked_up'));
begin
  update public.orders set shared_course = v_shared
  where driver_id = v_driver and status in ('assigned', 'picked_up') and shared_course <> v_shared;
  if new.shared_course and (new.driver_id is null or new.status not in ('assigned', 'picked_up')) then
    update public.orders set shared_course = false where id = new.id;
  end if;
  return null;
end;
$$;
create trigger orders_mark_shared after update of driver_id, status on public.orders
  for each row when (coalesce(new.driver_id, old.driver_id) is not null
    and (old.driver_id is distinct from new.driver_id or old.status is distinct from new.status))
  execute function private.mark_shared_courses();

-- Le téléphone envoie la position pour la course affichée : l'autre client la reçoit aussi
create function private.share_driver_position() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.order_tracking (order_id, driver_id, lat, lng, accuracy_m, updated_at)
  select o.id, new.driver_id, new.lat, new.lng, new.accuracy_m, new.updated_at
  from public.orders o
  where o.driver_id = new.driver_id and o.status in ('assigned', 'picked_up') and o.id <> new.order_id
  on conflict (order_id) do update
    set driver_id = excluded.driver_id, lat = excluded.lat, lng = excluded.lng,
        accuracy_m = excluded.accuracy_m, updated_at = excluded.updated_at;
  return null;
end;
$$;
create trigger order_tracking_share_position after insert or update on public.order_tracking
  for each row when (pg_trigger_depth() = 0) execute function private.share_driver_position();

revoke all on function private.second_course_km(uuid, uuid, uuid), private.check_second_course(uuid, uuid),
  private.guard_second_counter_offer(), private.mark_shared_courses(),
  private.share_driver_position() from public, anon, authenticated;
revoke all on function public.my_second_courses() from public, anon;
grant execute on function public.my_second_courses() to authenticated;

-- Suivi sans compte (0055), avec « shared » : l'heure d'arrivée n'est plus sûre à deux courses
create or replace function public.track_parcel(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'status', o.status,
    'scheduled_for', o.scheduled_for,
    'shared', o.shared_course,
    'sender', nullif(split_part(trim(c.full_name), ' ', 1), ''),
    'driver', case when o.driver_id is not null then nullif(split_part(trim(p.full_name), ' ', 1), '') end,
    'vehicle', case when o.driver_id is not null then d.vehicle_type end,
    'position', case when o.status = 'picked_up' and t.order_id is not null then jsonb_build_object(
      'lat', t.lat, 'lng', t.lng, 'accuracy_m', t.accuracy_m, 'updated_at', t.updated_at) end,
    'km_left', case when o.status = 'picked_up' and t.order_id is not null then
      round(private.delivery_km(t.lat, t.lng, o.delivery_lat, o.delivery_lng)::numeric, 1) end
  )
  from public.tracking_links l
  join public.orders o on o.id = l.order_id
  join public.profiles c on c.id = o.customer_id
  left join public.profiles p on p.id = o.driver_id
  left join public.driver_profiles d on d.id = o.driver_id
  left join public.order_tracking t on t.order_id = o.id and t.driver_id = o.driver_id
  where l.token = p_token
    and coalesce(o.delivered_at, o.cancelled_at, 'infinity') > now() - interval '24 hours';
$$;
