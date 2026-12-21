-- Notes et avis après livraison, et fiche publique (prénom, note, courses,
-- véhicule) affichée sur les offres et le suivi.

create table public.ratings (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  rater_id uuid not null references public.profiles (id) on delete cascade,
  ratee_id uuid not null references public.profiles (id) on delete cascade,
  rater_role text not null check (rater_role in ('client', 'livreur')),
  stars smallint not null check (stars between 1 and 5),
  comment text check (comment is null or length(comment) <= 300),
  created_at timestamptz not null default now(),
  unique (order_id, rater_id),
  check (rater_id <> ratee_id)
);
create index ratings_ratee_id_idx on public.ratings (ratee_id);

alter table public.ratings enable row level security;
-- Écritures uniquement par rate_order
revoke insert, update, delete on public.ratings from anon, authenticated;

create policy "notes: l'auteur, la personne notée, l'admin" on public.ratings
  for select to authenticated using (
    rater_id = (select auth.uid())
    or ratee_id = (select auth.uid())
    or (select private.is_admin())
  );

-- Noter l'autre personne d'une commande livrée (client ↔ livreur), une fois,
-- dans les 7 jours qui suivent la livraison.
create function public.rate_order(p_order_id uuid, p_stars integer, p_comment text default null)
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
revoke all on function public.rate_order(uuid, integer, text) from public, anon;
grant execute on function public.rate_order(uuid, integer, text) to authenticated;

-- Fiche publique : prénom seulement, note moyenne, nombre de notes, courses
-- livrées (en tant que livreur pour un livreur, sinon en tant que client) et
-- véhicule. Aucune donnée de contact.
create function public.get_user_cards(p_ids uuid[])
returns table (
  id uuid,
  first_name text,
  role text,
  rating_avg numeric,
  rating_count integer,
  deliveries_count integer,
  vehicle_type text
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
    d.vehicle_type
  from public.profiles p
  left join public.driver_profiles d on d.id = p.id
  where auth.uid() is not null
    and p.id = any (p_ids[1:50]);
$$;
revoke all on function public.get_user_cards(uuid[]) from public, anon;
grant execute on function public.get_user_cards(uuid[]) to authenticated;
