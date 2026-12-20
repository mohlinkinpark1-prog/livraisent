-- Livraisent : le livreur récupère la commande puis la livre avec le code
-- du client. Un mauvais code n'annule pas la transaction (pas de raise) :
-- le compteur d'essais doit être enregistré.

-- Commande du livreur connecté, verrouillée ; exception sinon.
create function private.lock_driver_order(p_order_id uuid) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  v_order public.orders;
begin
  if auth.uid() is null then
    raise exception 'Connexion requise';
  end if;

  select o.* into v_order
  from public.orders o
  join public.profiles p on p.id = o.driver_id
  join public.driver_profiles d on d.id = o.driver_id
  where o.id = p_order_id
    and o.driver_id = auth.uid()
    and p.is_active and d.is_active
  for update of o;

  if not found then
    raise exception 'Course introuvable';
  end if;
  return v_order;
end;
$$;
revoke all on function private.lock_driver_order(uuid) from public, anon, authenticated;

create function public.mark_picked_up(p_order_id uuid) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  v_order public.orders := private.lock_driver_order(p_order_id);
begin
  if v_order.status <> 'assigned' then
    raise exception 'Cette course a déjà été récupérée';
  end if;
  update public.orders set status = 'picked_up', picked_up_at = now()
  where id = p_order_id
  returning * into v_order;
  return v_order;
end;
$$;

create function public.confirm_delivery(p_order_id uuid, p_code text, p_cash_received_dzd integer)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_order public.orders := private.lock_driver_order(p_order_id);
  v_code public.delivery_codes;
  v_max integer;
  v_remaining integer;
begin
  if v_order.status <> 'picked_up' then
    raise exception 'Confirmez d''abord la récupération de la commande';
  end if;
  if p_cash_received_dzd is null or p_cash_received_dzd < 0 or p_cash_received_dzd > 10000000 then
    raise exception 'Montant reçu invalide';
  end if;

  select * into v_code from public.delivery_codes where order_id = p_order_id for update;
  if not found then
    raise exception 'Code de livraison introuvable, contactez le support';
  end if;
  if v_code.locked_at is not null then
    return jsonb_build_object('ok', false, 'error', 'Code bloqué, contactez le support', 'remaining', 0);
  end if;

  if coalesce(trim(p_code), '') <> v_code.code then
    select coalesce(value::integer, 5) into v_max
    from public.platform_settings where key = 'delivery_code_max_attempts';
    v_max := coalesce(v_max, 5);

    update public.delivery_codes
    set failed_attempts = failed_attempts + 1,
        locked_at = case when failed_attempts + 1 >= v_max then now() else null end
    where order_id = p_order_id
    returning * into v_code;

    v_remaining := greatest(v_max - v_code.failed_attempts, 0);
    if v_remaining = 0 then
      return jsonb_build_object('ok', false, 'error', 'Code bloqué, contactez le support', 'remaining', 0);
    end if;
    return jsonb_build_object('ok', false, 'error', 'Code incorrect', 'remaining', v_remaining);
  end if;

  update public.orders
  set status = 'delivered', delivered_at = now(), cash_received_dzd = p_cash_received_dzd
  where id = p_order_id
  returning * into v_order;

  return jsonb_build_object('ok', true, 'order', to_jsonb(v_order));
end;
$$;

revoke all on function public.mark_picked_up(uuid) from public, anon;
revoke all on function public.confirm_delivery(uuid, text, integer) from public, anon;
grant execute on function public.mark_picked_up(uuid) to authenticated;
grant execute on function public.confirm_delivery(uuid, text, integer) to authenticated;
