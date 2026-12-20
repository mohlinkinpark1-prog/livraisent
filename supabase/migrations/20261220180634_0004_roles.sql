-- Livraisent : profils automatiques et inscription boutique / livreur.

-- ---------------------------------------------------------------------------
-- Profil créé à l'inscription. Le rôle est TOUJOURS client : les métadonnées
-- envoyées par le navigateur ne peuvent pas choisir le rôle.
-- ---------------------------------------------------------------------------
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_phone text := nullif(trim(new.raw_user_meta_data ->> 'phone'), '');
begin
  if v_phone is not null and v_phone !~ '^0[5-7][0-9]{8}$' then
    v_phone := null;  -- un numéro invalide ne doit pas bloquer l'inscription
  end if;

  insert into public.profiles (id, role, full_name, phone)
  values (
    new.id,
    'client',
    coalesce(left(trim(new.raw_user_meta_data ->> 'full_name'), 120), ''),
    v_phone
  );
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- register_shop : un client ouvre sa boutique (une seule par compte)
-- ---------------------------------------------------------------------------
create function public.register_shop(
  p_name text,
  p_address text,
  p_lat double precision,
  p_lng double precision,
  p_phone text
) returns public.shops
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_shop public.shops;
begin
  if v_uid is null then
    raise exception 'Connexion requise';
  end if;

  if not exists (
    select 1 from public.profiles
    where id = v_uid and role = 'client' and is_active
  ) or exists (select 1 from public.shops where owner_id = v_uid) then
    raise exception 'Vous avez déjà une boutique ou un autre rôle';
  end if;

  if coalesce(trim(p_name), '') = '' then
    raise exception 'Le nom de la boutique est obligatoire';
  end if;
  if coalesce(trim(p_address), '') = '' then
    raise exception 'L''adresse de la boutique est obligatoire';
  end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'Position de la boutique invalide';
  end if;
  if p_phone is null or trim(p_phone) !~ '^0[5-7][0-9]{8}$' then
    raise exception 'Numéro de téléphone invalide (ex. 0555123456)';
  end if;

  insert into public.shops (owner_id, name, address, lat, lng, phone)
  values (v_uid, trim(p_name), trim(p_address), p_lat, p_lng, trim(p_phone))
  returning * into v_shop;

  update public.profiles set role = 'boutique' where id = v_uid;

  return v_shop;
end;
$$;

-- ---------------------------------------------------------------------------
-- register_driver : un client devient livreur
-- ---------------------------------------------------------------------------
create function public.register_driver(p_vehicle_type text)
returns public.driver_profiles
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_driver public.driver_profiles;
begin
  if v_uid is null then
    raise exception 'Connexion requise';
  end if;

  if not exists (
    select 1 from public.profiles
    where id = v_uid and role = 'client' and is_active
  ) then
    raise exception 'Seul un compte client peut devenir livreur';
  end if;

  if p_vehicle_type is null or p_vehicle_type not in ('vélo', 'moto', 'scooter', 'voiture') then
    raise exception 'Type de véhicule invalide';
  end if;

  insert into public.driver_profiles (id, vehicle_type)
  values (v_uid, p_vehicle_type)
  returning * into v_driver;

  update public.profiles set role = 'livreur' where id = v_uid;

  return v_driver;
end;
$$;

revoke all on function public.register_shop(text, text, double precision, double precision, text) from public, anon;
revoke all on function public.register_driver(text) from public, anon;
grant execute on function public.register_shop(text, text, double precision, double precision, text) to authenticated;
grant execute on function public.register_driver(text) to authenticated;
