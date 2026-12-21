-- Vérification des livreurs : pièce d'identité, permis et plaque (sauf vélo),
-- envoyés dans un espace privé, validés par l'admin avant la première course.

alter table public.driver_profiles
  add column verification_status text not null default 'none'
    check (verification_status in ('none', 'pending', 'approved', 'rejected')),
  add column verification_note text,
  add column plate_number text,
  add column documents_submitted_at timestamptz,
  add column verified_at timestamptz,
  add column verified_by uuid references public.profiles (id);

-- Les livreurs déjà inscrits gardent leur accès (comptes de test)
update public.driver_profiles set verification_status = 'approved', verified_at = now();

create index driver_profiles_pending_idx on public.driver_profiles (documents_submitted_at)
  where verification_status = 'pending';

-- Documents demandés selon le véhicule
create function private.required_driver_documents(p_vehicle text) returns text[]
language sql immutable set search_path = '' as $$
  select case when p_vehicle = 'vélo' then array['identite'] else array['identite', 'permis', 'plaque'] end;
$$;
grant execute on function private.required_driver_documents(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Espace privé des documents : « {id du livreur}/identite|permis|plaque »
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('driver-documents', 'driver-documents', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Le livreur dépose ou remplace ses documents tant qu'ils ne sont pas en cours de validation ou validés
create function private.can_upload_driver_document(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.driver_profiles d
    join public.profiles p on p.id = d.id
    where d.id = auth.uid()
      and d.id::text = (storage.foldername(p_name))[1]
      and array_length(storage.foldername(p_name), 1) = 1
      and split_part(p_name, '/', 2) in ('identite', 'permis', 'plaque')
      and p.role = 'livreur' and p.is_active and d.is_active
      and d.verification_status in ('none', 'rejected')
  );
$$;
revoke all on function private.can_upload_driver_document(text) from public, anon;
grant execute on function private.can_upload_driver_document(text) to authenticated;

create policy "documents livreur: lecture par le livreur ou l'admin" on storage.objects
  for select to authenticated using (
    bucket_id = 'driver-documents'
    and ((storage.foldername(name))[1] = (select auth.uid())::text or (select private.is_admin()))
  );
create policy "documents livreur: dépôt par le livreur" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'driver-documents' and private.can_upload_driver_document(name));
create policy "documents livreur: remplacement par le livreur" on storage.objects
  for update to authenticated
  using (bucket_id = 'driver-documents' and private.can_upload_driver_document(name))
  with check (bucket_id = 'driver-documents' and private.can_upload_driver_document(name));

-- ---------------------------------------------------------------------------
-- Envoi pour validation
-- ---------------------------------------------------------------------------
create function public.submit_driver_documents(p_plate_number text default null)
returns public.driver_profiles
language plpgsql security definer set search_path = '' as $$
declare
  v_driver public.driver_profiles;
  v_plate text := nullif(upper(regexp_replace(trim(coalesce(p_plate_number, '')), '\s+', ' ', 'g')), '');
  v_doc text;
begin
  select d.* into v_driver
  from public.driver_profiles d join public.profiles p on p.id = d.id
  where d.id = auth.uid() and p.role = 'livreur' and p.is_active and d.is_active
  for update of d;
  if not found then
    raise exception 'Réservé aux livreurs';
  end if;
  if v_driver.verification_status = 'pending' then
    raise exception 'Vos documents sont déjà en cours de vérification';
  end if;
  if v_driver.verification_status = 'approved' then
    raise exception 'Votre compte est déjà vérifié';
  end if;

  if v_driver.vehicle_type <> 'vélo' then
    if v_plate is null or v_plate !~ '^[0-9][0-9 -]{4,18}[0-9]$' then
      raise exception 'Numéro d''immatriculation invalide (ex. 12345 116 16)';
    end if;
  else
    v_plate := null;
  end if;

  foreach v_doc in array private.required_driver_documents(v_driver.vehicle_type) loop
    if not exists (
      select 1 from storage.objects
      where bucket_id = 'driver-documents' and name = v_driver.id::text || '/' || v_doc
    ) then
      raise exception 'Document manquant : %', case v_doc
        when 'identite' then 'pièce d''identité'
        when 'permis' then 'permis de conduire'
        else 'photo de la plaque' end;
    end if;
  end loop;

  update public.driver_profiles
  set verification_status = 'pending',
      verification_note = null,
      plate_number = v_plate,
      documents_submitted_at = now(),
      is_online = false
  where id = v_driver.id
  returning * into v_driver;
  return v_driver;
end;
$$;
revoke all on function public.submit_driver_documents(text) from public, anon;
grant execute on function public.submit_driver_documents(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Décision de l'admin
-- ---------------------------------------------------------------------------
create function public.admin_review_driver(p_driver_id uuid, p_approve boolean, p_note text default null)
returns public.driver_profiles
language plpgsql security definer set search_path = '' as $$
declare
  v_driver public.driver_profiles;
  v_note text := nullif(trim(coalesce(p_note, '')), '');
begin
  perform private.assert_admin();
  if p_approve is null then
    raise exception 'Choix invalide';
  end if;
  if not p_approve and v_note is null then
    raise exception 'Indiquez au livreur ce qu''il doit corriger';
  end if;
  if v_note is not null and length(v_note) > 300 then
    raise exception 'Motif trop long (300 caractères au plus)';
  end if;

  update public.driver_profiles
  set verification_status = case when p_approve then 'approved' else 'rejected' end,
      verification_note = v_note,
      verified_at = case when p_approve then now() else null end,
      verified_by = auth.uid()
  where id = p_driver_id and verification_status = 'pending'
  returning * into v_driver;
  if not found then
    raise exception 'Aucun document en attente pour ce livreur';
  end if;
  return v_driver;
end;
$$;
revoke all on function public.admin_review_driver(uuid, boolean, text) from public, anon;
grant execute on function public.admin_review_driver(uuid, boolean, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Pas de course avant validation
-- ---------------------------------------------------------------------------
-- Passer en ligne demande un compte vérifié
create function private.guard_driver_online() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.is_online and not old.is_online and new.verification_status <> 'approved' then
    raise exception 'Votre compte livreur doit être vérifié avant de passer en ligne';
  end if;
  return new;
end;
$$;
create trigger driver_profiles_guard_online before update of is_online on public.driver_profiles
  for each row execute function private.guard_driver_online();

-- Les courses ouvertes ne sont visibles que des livreurs vérifiés
create or replace function private.is_active_driver() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from profiles p
    join driver_profiles d on d.id = p.id
    where p.id = auth.uid() and p.role = 'livreur' and p.is_active and d.is_active
      and d.verification_status = 'approved'
  );
$$;

-- Accepter ou contre-proposer demande aussi un compte vérifié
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
  if exists (
    select 1 from public.orders
    where driver_id = p_driver and status in ('assigned', 'picked_up')
  ) then
    raise exception 'Terminez d''abord votre course en cours';
  end if;
end;
$$;
