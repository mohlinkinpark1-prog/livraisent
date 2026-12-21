-- Commande sans compte : les invités (connexion anonyme Supabase) peuvent
-- commander, mais pas ouvrir une boutique ni devenir livreur.

create or replace function public.register_shop(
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
  if coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'Créez un compte avec email et mot de passe pour ouvrir une boutique';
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

create or replace function public.register_driver(p_vehicle_type text)
returns public.driver_profiles
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_driver public.driver_profiles;
begin
  if v_uid is null then
    raise exception 'Connexion requise';
  end if;
  if coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'Créez un compte avec email et mot de passe pour devenir livreur';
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
