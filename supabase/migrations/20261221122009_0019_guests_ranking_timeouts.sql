-- 1. Seuls les clients inscrits (pas les invités) peuvent être notés par le livreur.
-- 2. Classement public des livreurs par note (prénom, véhicule, note : aucun contact).
-- 3. Course non prise : notification renvoyée aux livreurs après 10 min,
--    commande annulée après 30 min.

-- ---------------------------------------------------------------------------
-- 1. Invités
-- ---------------------------------------------------------------------------
create function private.is_guest(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select is_anonymous from auth.users where id = p_user), false);
$$;
revoke all on function private.is_guest(uuid) from public, anon, authenticated;

create or replace function public.rate_order(p_order_id uuid, p_stars integer, p_comment text default null)
returns public.ratings
language plpgsql security definer set search_path = '' as $$
declare
  v_order public.orders;
  v_role text;
  v_ratee uuid;
  v_comment text := nullif(trim(coalesce(p_comment, '')), '');
  v_rating public.ratings;
begin
  if p_stars is null or p_stars < 1 or p_stars > 5 then
    raise exception 'Choisissez une note de 1 à 5 étoiles';
  end if;
  if v_comment is not null and length(v_comment) > 300 then
    raise exception 'Commentaire trop long (300 caractères au plus)';
  end if;

  select * into v_order from public.orders where id = p_order_id;
  if not found or auth.uid() is null
     or auth.uid() not in (v_order.customer_id, coalesce(v_order.driver_id, v_order.customer_id)) then
    raise exception 'Commande introuvable';
  end if;
  if v_order.status <> 'delivered' or v_order.driver_id is null then
    raise exception 'Vous pourrez noter une fois la commande livrée';
  end if;
  if v_order.delivered_at < now() - interval '7 days' then
    raise exception 'Le délai pour noter cette commande est dépassé';
  end if;

  if auth.uid() = v_order.customer_id then
    v_role := 'client';
    v_ratee := v_order.driver_id;
  else
    v_role := 'livreur';
    v_ratee := v_order.customer_id;
    if private.is_guest(v_ratee) then
      raise exception 'Ce client a commandé sans compte : il ne peut pas être noté';
    end if;
  end if;

  insert into public.ratings (order_id, rater_id, ratee_id, rater_role, stars, comment)
  values (p_order_id, auth.uid(), v_ratee, v_role, p_stars, v_comment)
  on conflict (order_id, rater_id) do nothing
  returning * into v_rating;
  if v_rating.id is null then
    raise exception 'Vous avez déjà noté cette commande';
  end if;
  return v_rating;
end;
$$;

-- La fiche publique dit si la personne est un invité (pas de note possible)
drop function public.get_user_cards(uuid[]);
create function public.get_user_cards(p_ids uuid[])
returns table (
  id uuid,
  first_name text,
  role text,
  rating_avg numeric,
  rating_count integer,
  deliveries_count integer,
  vehicle_type text,
  is_guest boolean
)
language sql stable security definer set search_path = '' as $$
  select
    p.id,
    nullif(split_part(trim(p.full_name), ' ', 1), ''),
    p.role::text,
    (select round(avg(r.stars), 1) from public.ratings r where r.ratee_id = p.id),
    (select count(*)::int from public.ratings r where r.ratee_id = p.id),
    case when p.role = 'livreur'
      then (select count(*)::int from public.orders o where o.driver_id = p.id and o.status = 'delivered')
      else (select count(*)::int from public.orders o where o.customer_id = p.id and o.status = 'delivered')
    end,
    d.vehicle_type,
    private.is_guest(p.id)
  from public.profiles p
  left join public.driver_profiles d on d.id = p.id
  where auth.uid() is not null
    and p.id = any (p_ids[1:50]);
$$;
revoke all on function public.get_user_cards(uuid[]) from public, anon;
grant execute on function public.get_user_cards(uuid[]) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Classement des livreurs
-- ---------------------------------------------------------------------------
-- Livreurs vérifiés et actifs ; ceux qui ont des notes d'abord, meilleure
-- moyenne puis plus d'avis puis plus de courses. Prénom seulement.
create function public.get_driver_ranking(p_limit integer default 50)
returns table (
  rank integer,
  id uuid,
  first_name text,
  vehicle_type text,
  rating_avg numeric,
  rating_count integer,
  deliveries_count integer
)
language sql stable security definer set search_path = '' as $$
  with stats as (
    select
      d.id,
      nullif(split_part(trim(p.full_name), ' ', 1), '') as first_name,
      d.vehicle_type,
      (select round(avg(r.stars), 1) from public.ratings r where r.ratee_id = d.id) as rating_avg,
      (select count(*)::int from public.ratings r where r.ratee_id = d.id) as rating_count,
      (select count(*)::int from public.orders o where o.driver_id = d.id and o.status = 'delivered') as deliveries_count
    from public.driver_profiles d
    join public.profiles p on p.id = d.id
    where p.role = 'livreur' and p.is_active and d.is_active and d.verification_status = 'approved'
  )
  select
    (row_number() over (order by (rating_count > 0) desc, rating_avg desc nulls last, rating_count desc, deliveries_count desc, first_name))::int,
    id, first_name, vehicle_type, rating_avg, rating_count, deliveries_count
  from stats
  where auth.uid() is not null
  order by 1
  limit least(greatest(coalesce(p_limit, 50), 1), 100);
$$;
revoke all on function public.get_driver_ranking(integer) from public, anon;
grant execute on function public.get_driver_ranking(integer) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Courses non prises
-- ---------------------------------------------------------------------------
alter table public.orders add column renotified_at timestamptz;

-- Événements à notifier par l'app (relance des livreurs, annulation au client)
create table public.order_timeout_events (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders (id) on delete cascade,
  kind text not null check (kind in ('reminder', 'expired')),
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index order_timeout_events_unsent_idx on public.order_timeout_events (created_at) where sent_at is null;
alter table public.order_timeout_events enable row level security;
-- Aucune policy : seules les fonctions ci-dessous (et le rôle service) y touchent
revoke all on public.order_timeout_events from anon, authenticated;

insert into public.platform_settings (key, value) values
  ('course_reminder_minutes', '10'),
  ('course_expire_minutes', '30')
on conflict (key) do nothing;

-- Annule les courses prêtes sans livreur depuis 30 min et marque celles à relancer à 10 min.
-- Le délai part du moment où la course est prête (ready_at), sinon de la création.
create function private.process_order_timeouts() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_remind interval := make_interval(mins => coalesce((select value::int from public.platform_settings where key = 'course_reminder_minutes'), 10));
  v_expire interval := make_interval(mins => coalesce((select value::int from public.platform_settings where key = 'course_expire_minutes'), 30));
begin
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

-- L'app récupère les événements à notifier, une seule fois chacun
create function public.claim_order_timeout_events()
returns table (order_id uuid, kind text)
language sql security definer set search_path = '' as $$
  update public.order_timeout_events
  set sent_at = now()
  where sent_at is null and created_at > now() - interval '1 hour'
  returning order_id, kind;
$$;
revoke all on function public.claim_order_timeout_events() from public, anon, authenticated;
grant execute on function public.claim_order_timeout_events() to service_role;

-- Tâche planifiée (chaque minute) : traite les délais puis, s'il y a des
-- notifications à envoyer, réveille l'app. Seulement si pg_cron et pg_net
-- sont disponibles (projet Supabase) ; ignoré sur une base de test.
create function private.run_order_timeouts() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.process_order_timeouts();
  if exists (select 1 from public.order_timeout_events where sent_at is null) then
    perform net.http_post(
      url := (select value from public.platform_settings where key = 'app_url') || '/api/cron/order-timeouts',
      body := '{}'::jsonb,
      headers := '{"Content-Type": "application/json"}'::jsonb
    );
  end if;
end;
$$;
revoke all on function private.run_order_timeouts() from public, anon, authenticated;

insert into public.platform_settings (key, value) values ('app_url', 'https://livraisent.vercel.app')
on conflict (key) do nothing;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron')
     and exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net with schema extensions;
    create extension if not exists pg_cron;
    perform cron.schedule('wassalli-order-timeouts', '* * * * *', 'select private.run_order_timeouts()');
  end if;
end;
$$;
