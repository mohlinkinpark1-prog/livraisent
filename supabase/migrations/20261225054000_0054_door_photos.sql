-- Photo de la porte et repère (demande de Momo, 24/12/2026) : le livreur trouve sans appeler.
-- Ce sont des données privées : ni la boutique, ni les livreurs qui regardent les courses
-- ouvertes ne les voient. Seul le livreur de la course y a accès, et seulement pendant sa course.
-- Elles sont donc à part, et pas dans « orders », lisible par toutes ces personnes.

alter table public.saved_addresses
  add column landmark text check (length(trim(landmark)) between 1 and 200),
  add column photo_path text check (photo_path like user_id::text || '/%');

create table public.order_places (
  order_id uuid primary key references public.orders (id) on delete cascade,
  landmark text check (length(landmark) between 1 and 200),
  photo_path text,
  updated_at timestamptz not null default now()
);
alter table public.order_places enable row level security;
revoke all on public.order_places from anon, authenticated;
grant select on public.order_places to authenticated;

create function private.can_read_order_place(p_order_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_admin() or exists (
    select 1 from public.orders o
    where o.id = p_order_id
      and (o.customer_id = auth.uid() or (o.driver_id = auth.uid() and o.status in ('assigned', 'picked_up')))
  );
$$;
revoke all on function private.can_read_order_place(uuid) from public, anon;
grant execute on function private.can_read_order_place(uuid) to authenticated;
create policy "repères: client, livreur pendant la course, admin" on public.order_places
  for select to authenticated using (private.can_read_order_place(order_id));

-- ---------------------------------------------------------------------------
-- Photos : « {id du client}/{uuid}.jpg », espace privé
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('door-photos', 'door-photos', false, 5242880, array['image/jpeg'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Trente photos au plus par personne : les anciennes, inutilisées, sont effacées chaque jour
create function private.can_upload_door_photo(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_name ~ ('^' || auth.uid()::text || '/[0-9a-f-]{36}\.jpg$')
    and exists (select 1 from public.profiles where id = auth.uid() and is_active)
    and (select count(*) from storage.objects
         where bucket_id = 'door-photos' and (storage.foldername(name))[1] = auth.uid()::text) < 30;
$$;

create function private.can_read_door_photo(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select (storage.foldername(p_name))[1] = auth.uid()::text or private.is_admin() or exists (
    select 1 from public.order_places pl join public.orders o on o.id = pl.order_id
    where pl.photo_path = p_name and o.driver_id = auth.uid() and o.status in ('assigned', 'picked_up')
  );
$$;
create index order_places_photo_idx on public.order_places (photo_path) where photo_path is not null;

revoke all on function private.can_upload_door_photo(text), private.can_read_door_photo(text) from public, anon;
grant execute on function private.can_upload_door_photo(text), private.can_read_door_photo(text) to authenticated;

create policy "portes: lecture client, livreur pendant la course, admin" on storage.objects
  for select to authenticated using (bucket_id = 'door-photos' and private.can_read_door_photo(name));
create policy "portes: dépôt par le client" on storage.objects
  for insert to authenticated with check (bucket_id = 'door-photos' and private.can_upload_door_photo(name));

-- ---------------------------------------------------------------------------
-- Le client ajoute ou change le repère et la photo, jusqu'à la livraison
-- ---------------------------------------------------------------------------
create function public.set_order_place(p_order_id uuid, p_landmark text, p_photo_path text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_landmark text := nullif(trim(coalesce(p_landmark, '')), '');
  v_photo text := nullif(p_photo_path, '');
begin
  if auth.uid() is null then
    raise exception 'Connexion requise';
  end if;
  perform 1 from public.orders
  where id = p_order_id and customer_id = auth.uid() and status not in ('delivered', 'failed', 'cancelled')
  for update;
  if not found then
    raise exception 'Commande introuvable';
  end if;
  if length(v_landmark) > 200 then
    raise exception 'Repère trop long (200 caractères maximum)';
  end if;
  if v_photo is not null and (
    (storage.foldername(v_photo))[1] is distinct from auth.uid()::text
    or not exists (select 1 from storage.objects where bucket_id = 'door-photos' and name = v_photo)
  ) then
    raise exception 'Photo introuvable, reprenez-la';
  end if;
  if v_landmark is null and v_photo is null then
    delete from public.order_places where order_id = p_order_id;
  else
    insert into public.order_places (order_id, landmark, photo_path) values (p_order_id, v_landmark, v_photo)
    on conflict (order_id) do update set landmark = excluded.landmark, photo_path = excluded.photo_path, updated_at = now();
  end if;
  -- La page du livreur suit les changements de « orders » en direct
  update public.orders set updated_at = now() where id = p_order_id;
end;
$$;
revoke all on function public.set_order_place(uuid, text, text) from public, anon;
grant execute on function public.set_order_place(uuid, text, text) to authenticated;

-- Compte vidé (0039) : ses repères partent aussi. Déclencheur à part de forget_account.
create function private.forget_places() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.order_places pl using public.orders o where o.id = pl.order_id and o.customer_id = new.id;
  return null;
end;
$$;
revoke all on function private.forget_places() from public, anon, authenticated;
create trigger profiles_forget_places after update of full_name on public.profiles
  for each row when (new.full_name = 'Compte supprimé' and not new.is_active)
  execute function private.forget_places();
