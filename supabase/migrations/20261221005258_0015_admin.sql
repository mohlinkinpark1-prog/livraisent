-- Espace admin (tâche 16) : désactiver un compte, annuler une commande,
-- débloquer un code de livraison, régler les prix. Tout passe par des
-- fonctions qui vérifient d'abord que l'appelant est un admin actif.

create function private.assert_admin() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and is_active
  ) then
    raise exception 'Réservé aux administrateurs';
  end if;
end;
$$;
revoke all on function private.assert_admin() from public, anon, authenticated;

-- Activer ou désactiver un compte (et sa boutique ou son profil livreur)
create function public.admin_set_account_active(p_profile_id uuid, p_active boolean)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.assert_admin();
  if p_profile_id = auth.uid() then
    raise exception 'Vous ne pouvez pas désactiver votre propre compte';
  end if;
  if p_active is null then
    raise exception 'Choix invalide';
  end if;

  update public.profiles set is_active = p_active where id = p_profile_id;
  if not found then
    raise exception 'Compte introuvable';
  end if;

  update public.shops
  set is_active = p_active,
      is_open = case when p_active then is_open else false end
  where owner_id = p_profile_id;

  update public.driver_profiles
  set is_active = p_active,
      is_online = case when p_active then is_online else false end
  where id = p_profile_id;
end;
$$;
revoke all on function public.admin_set_account_active(uuid, boolean) from public, anon;
grant execute on function public.admin_set_account_active(uuid, boolean) to authenticated;

-- Annuler une commande en cours, avec un motif visible par le client
create function public.admin_cancel_order(p_order_id uuid, p_reason text)
returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  v_order public.orders;
begin
  perform private.assert_admin();
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'Indiquez le motif de l''annulation';
  end if;
  if length(p_reason) > 300 then
    raise exception 'Motif trop long (300 caractères maximum)';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Commande introuvable';
  end if;
  if v_order.status in ('delivered', 'cancelled', 'failed') then
    raise exception 'Cette commande est déjà terminée';
  end if;

  update public.orders
  set status = 'cancelled',
      cancel_reason = trim(p_reason),
      cancelled_by = 'admin',
      cancelled_at = now()
  where id = p_order_id
  returning * into v_order;
  return v_order;
end;
$$;
revoke all on function public.admin_cancel_order(uuid, text) from public, anon;
grant execute on function public.admin_cancel_order(uuid, text) to authenticated;

-- Débloquer le code de livraison après 5 essais ratés
create function public.admin_unlock_delivery_code(p_order_id uuid)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.assert_admin();
  update public.delivery_codes
  set failed_attempts = 0, locked_at = null
  where order_id = p_order_id;
  if not found then
    raise exception 'Code de livraison introuvable';
  end if;
end;
$$;
revoke all on function public.admin_unlock_delivery_code(uuid) from public, anon;
grant execute on function public.admin_unlock_delivery_code(uuid) to authenticated;

-- Prix de livraison (conseillé, minimum, maximum) et commission plateforme
create function public.admin_update_pricing(
  p_suggested_fee_dzd integer,
  p_min_fee_dzd integer,
  p_max_fee_dzd integer,
  p_commission_pct numeric
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.assert_admin();
  if p_min_fee_dzd is null or p_suggested_fee_dzd is null or p_max_fee_dzd is null
     or p_min_fee_dzd < 1 or p_min_fee_dzd > p_suggested_fee_dzd or p_suggested_fee_dzd > p_max_fee_dzd
     or p_max_fee_dzd > 100000 then
    raise exception 'Prix invalides : il faut minimum ≤ conseillé ≤ maximum';
  end if;
  if p_commission_pct is null or p_commission_pct < 0 or p_commission_pct > 50 then
    raise exception 'Commission entre 0 et 50 %%';
  end if;

  insert into public.platform_settings (key, value) values
    ('delivery_fee_dzd', p_suggested_fee_dzd::text),
    ('delivery_fee_min_dzd', p_min_fee_dzd::text),
    ('delivery_fee_max_dzd', p_max_fee_dzd::text),
    ('platform_commission_pct', p_commission_pct::text)
  on conflict (key) do update set value = excluded.value;
end;
$$;
revoke all on function public.admin_update_pricing(integer, integer, integer, numeric) from public, anon;
grant execute on function public.admin_update_pricing(integer, integer, integer, numeric) to authenticated;
