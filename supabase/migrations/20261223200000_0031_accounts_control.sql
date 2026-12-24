-- Contrôle des comptes (demande de Momo, 23/12/2026).
--   1. l'admin voit tous les comptes (clients compris), les corrige, les supprime ;
--   2. chacun gère le sien : le livreur change de véhicule, tout le monde peut
--      supprimer son compte ;
--   3. un numéro se confirme tout seul quand le message WhatsApp arrive.

-- ---------------------------------------------------------------------------
-- 1. Liste des comptes (l'e-mail est dans auth.users, invisible par l'API)
-- ---------------------------------------------------------------------------
create function public.admin_list_accounts(
  p_search text default null,
  p_role text default null,
  p_id uuid default null,
  p_offset integer default 0
) returns table (
  id uuid, role text, full_name text, phone text, email text, is_guest boolean, is_active boolean,
  phone_confirmed boolean, created_at timestamptz, orders_count bigint, open_orders bigint, total bigint
)
language plpgsql stable security definer set search_path = '' as $$
declare
  -- « % » et « _ » cherchés tels quels ; un numéro se cherche avec ou sans espaces
  v_text text := replace(replace(replace(lower(trim(coalesce(p_search, ''))), '\', '\\'), '%', '\%'), '_', '\_');
  v_digits text := regexp_replace(coalesce(p_search, ''), '[\s.-]', '', 'g');
begin
  perform private.assert_admin();
  return query
  select p.id, p.role::text, p.full_name, p.phone, u.email::text, coalesce(u.is_anonymous, false), p.is_active,
    exists (select 1 from public.client_confirmations c where c.user_id = p.id and c.phone = p.phone),
    p.created_at,
    (select count(*) from public.orders o left join public.shops s on s.id = o.shop_id
      where p.id in (o.customer_id, o.driver_id, s.owner_id)),
    (select count(*) from public.orders o left join public.shops s on s.id = o.shop_id
      where p.id in (o.customer_id, o.driver_id, s.owner_id) and o.status not in ('delivered', 'failed', 'cancelled')),
    count(*) over ()
  from public.profiles p join auth.users u on u.id = p.id
  where (p_id is null or p.id = p_id)
    and (p_role is null or p.role::text = p_role)
    -- un compte effacé dont il ne reste que les commandes n'est plus un compte
    and coalesce(u.email, '') not like 'supprime-%@wassalli.invalid'
    and (v_text = ''
      or lower(p.full_name) like '%' || v_text || '%'
      or lower(coalesce(u.email, '')) like '%' || v_text || '%'
      or (v_digits ~ '^[0-9]+$' and p.phone like '%' || v_digits || '%')
      or exists (select 1 from public.shops s where s.owner_id = p.id and lower(s.name) like '%' || v_text || '%'))
  order by p.created_at desc, p.id
  limit 50 offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Corriger un compte
-- ---------------------------------------------------------------------------
create function public.admin_update_account(p_id uuid, p_full_name text, p_phone text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.assert_admin();
  if coalesce(trim(p_full_name), '') = '' or length(trim(p_full_name)) > 120 then
    raise exception 'Le nom est obligatoire';
  end if;
  if nullif(p_phone, '') is not null and p_phone !~ '^0[5-7][0-9]{8}$' then
    raise exception 'Numéro de téléphone invalide (ex. 0555123456)';
  end if;
  update public.profiles set full_name = trim(p_full_name), phone = nullif(p_phone, '') where id = p_id;
  if not found then
    raise exception 'Compte introuvable';
  end if;
end;
$$;

create function private.check_plate(p_vehicle text, p_plate text) returns text
language plpgsql immutable set search_path = '' as $$
declare
  v_plate text := nullif(upper(regexp_replace(trim(coalesce(p_plate, '')), '\s+', ' ', 'g')), '');
begin
  if p_vehicle is null or p_vehicle not in ('vélo', 'moto', 'scooter', 'voiture') then
    raise exception 'Type de véhicule invalide';
  end if;
  if p_vehicle = 'vélo' then
    return null;
  end if;
  if v_plate is null or v_plate !~ '^[0-9][0-9 -]{4,18}[0-9]$' then
    raise exception 'Numéro d''immatriculation invalide (ex. 12345 116 16)';
  end if;
  return v_plate;
end;
$$;

-- L'admin corrige sans redemander les documents
create function public.admin_update_driver(p_id uuid, p_vehicle_type text, p_plate_number text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.assert_admin();
  update public.driver_profiles
  set vehicle_type = p_vehicle_type, plate_number = private.check_plate(p_vehicle_type, p_plate_number)
  where id = p_id;
  if not found then
    raise exception 'Livreur introuvable';
  end if;
end;
$$;

create function public.admin_update_shop(
  p_owner_id uuid, p_name text, p_description text, p_phone text, p_category text,
  p_address text, p_lat double precision, p_lng double precision
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.assert_admin();
  if coalesce(trim(p_name), '') = '' then
    raise exception 'Le nom de la boutique est obligatoire';
  end if;
  if coalesce(trim(p_address), '') = '' then
    raise exception 'L''adresse de la boutique est obligatoire';
  end if;
  if p_phone is null or p_phone !~ '^0[5-7][0-9]{8}$' then
    raise exception 'Numéro de téléphone invalide (ex. 0555123456)';
  end if;
  update public.shops
  set name = trim(p_name), description = nullif(trim(coalesce(p_description, '')), ''), phone = p_phone,
      category = p_category, address = trim(p_address), lat = p_lat, lng = p_lng
  where owner_id = p_owner_id;
  if not found then
    raise exception 'Boutique introuvable';
  end if;
end;
$$;

-- Le livreur change de véhicule ou de plaque : ses documents sont à revérifier.
create function public.update_my_vehicle(p_vehicle_type text, p_plate_number text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_driver public.driver_profiles;
  v_plate text := private.check_plate(p_vehicle_type, p_plate_number);
begin
  select d.* into v_driver
  from public.driver_profiles d join public.profiles p on p.id = d.id
  where d.id = auth.uid() and p.role = 'livreur' and p.is_active and d.is_active
  for update of d;
  if not found then
    raise exception 'Réservé aux livreurs';
  end if;
  if v_driver.vehicle_type = p_vehicle_type and v_driver.plate_number is not distinct from v_plate then
    return;
  end if;
  if exists (select 1 from public.orders where driver_id = v_driver.id and status in ('assigned', 'picked_up')) then
    raise exception 'Terminez votre course avant de changer de véhicule';
  end if;
  update public.driver_profiles
  set vehicle_type = p_vehicle_type, plate_number = v_plate, is_online = false,
      -- Un vélo ne demande que l'identité, déjà vérifiée
      verification_status = case
        when p_vehicle_type = 'vélo' and verification_status = 'approved' then 'approved' else 'none' end,
      verification_note = null
  where id = v_driver.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Supprimer un compte
-- ---------------------------------------------------------------------------
-- Sans commande ni recharge : tout disparaît. Sinon les commandes restent (les
-- autres personnes et les comptes en ont besoin), mais le compte est vidé : plus de
-- nom, de téléphone, d'e-mail ni de connexion possible.
create function private.erase_account(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_shop uuid;
begin
  perform 1 from public.profiles where id = p_id for update;
  if not found then
    raise exception 'Compte introuvable';
  end if;
  select id into v_shop from public.shops where owner_id = p_id for update;
  if exists (
    select 1 from public.orders
    where (customer_id = p_id or driver_id = p_id or shop_id = v_shop)
      and status not in ('delivered', 'failed', 'cancelled')
  ) then
    raise exception 'Ce compte a une commande en cours : terminez-la ou annulez-la d''abord';
  end if;

  if not exists (select 1 from public.orders where customer_id = p_id or driver_id = p_id or shop_id = v_shop)
     and not exists (select 1 from public.points_entries where user_id = p_id and kind <> 'order') then
    delete from auth.users where id = p_id;
    return;
  end if;

  update public.profiles set full_name = 'Compte supprimé', phone = null, is_active = false where id = p_id;
  update public.shops set is_active = false, is_open = false, phone = null, description = null where id = v_shop;
  delete from public.products where shop_id = v_shop;
  update public.driver_profiles
  set is_active = false, is_online = false, plate_number = null, current_lat = null, current_lng = null
  where id = p_id;
  delete from public.push_subscriptions where user_id = p_id;
  delete from public.client_confirmations where user_id = p_id;
  update public.recharge_requests set status = 'cancelled' where user_id = p_id and status = 'pending';
  delete from auth.sessions where user_id = p_id;
  delete from auth.identities where user_id = p_id;
  update auth.users
  set email = 'supprime-' || p_id || '@wassalli.invalid', encrypted_password = '', raw_user_meta_data = '{}',
      banned_until = 'infinity'
  where id = p_id;
end;
$$;

create function public.admin_delete_account(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.assert_admin();
  if exists (select 1 from public.profiles where id = p_id and role = 'admin') then
    raise exception 'Un compte admin ne se supprime pas ici';
  end if;
  perform private.erase_account(p_id);
end;
$$;

create function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'Connexion requise';
  end if;
  if exists (select 1 from public.profiles where id = auth.uid() and (role = 'admin' or not is_active)) then
    raise exception 'Contactez l''équipe Wassalli pour supprimer ce compte';
  end if;
  perform private.erase_account(auth.uid());
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Numéro confirmé par le message WhatsApp lui-même
-- ---------------------------------------------------------------------------
-- WhatsApp garantit le numéro de l'expéditeur : si c'est celui du client et que le
-- message cite sa commande, le client est confirmé. Appelée par le serveur seulement.
create function public.confirm_client_by_whatsapp(p_phone text, p_refs text[]) returns setof uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_customer uuid;
begin
  for v_customer in
    select distinct o.customer_id
    from public.orders o join public.profiles p on p.id = o.customer_id
    where o.needs_confirmation and p.phone = p_phone and p.is_active
      and o.status not in ('delivered', 'failed', 'cancelled')
      and left(o.id::text, 8) = any (p_refs)
  loop
    insert into public.client_confirmations (user_id, phone) values (v_customer, p_phone)
    on conflict (user_id) do update set phone = excluded.phone, confirmed_by = null, confirmed_at = now();
    return query
      update public.orders set needs_confirmation = false
      where customer_id = v_customer and needs_confirmation
      returning id;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Droits
-- ---------------------------------------------------------------------------
revoke all on function private.check_plate(text, text), private.erase_account(uuid) from public, anon, authenticated;
revoke all on function
  public.admin_list_accounts(text, text, uuid, integer), public.admin_update_account(uuid, text, text),
  public.admin_update_driver(uuid, text, text),
  public.admin_update_shop(uuid, text, text, text, text, text, double precision, double precision),
  public.admin_delete_account(uuid), public.update_my_vehicle(text, text), public.delete_my_account()
from public, anon;
grant execute on function
  public.admin_list_accounts(text, text, uuid, integer), public.admin_update_account(uuid, text, text),
  public.admin_update_driver(uuid, text, text),
  public.admin_update_shop(uuid, text, text, text, text, text, double precision, double precision),
  public.admin_delete_account(uuid), public.update_my_vehicle(text, text), public.delete_my_account()
to authenticated;
revoke all on function public.confirm_client_by_whatsapp(text, text[]) from public, anon, authenticated;
grant execute on function public.confirm_client_by_whatsapp(text, text[]) to service_role;
