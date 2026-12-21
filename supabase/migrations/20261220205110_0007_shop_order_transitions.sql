-- Livraisent : la boutique accepte, prépare ou refuse ses commandes.
-- Les commandes ne sont jamais modifiées directement (aucune policy update) :
-- tout passe par ces fonctions, qui vérifient la boutique et le statut.

-- Commande de la boutique de l'appelant, verrouillée ; exception sinon.
create function private.lock_shop_order(p_order_id uuid) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  v_order public.orders;
begin
  if auth.uid() is null then
    raise exception 'Connexion requise';
  end if;

  select o.* into v_order
  from public.orders o
  join public.shops s on s.id = o.shop_id
  join public.profiles p on p.id = s.owner_id
  where o.id = p_order_id
    and s.owner_id = auth.uid()
    and s.is_active
    and p.is_active
  for update of o;

  if not found then
    raise exception 'Commande introuvable';
  end if;
  return v_order;
end;
$$;
revoke all on function private.lock_shop_order(uuid) from public, anon, authenticated;

create function public.shop_accept_order(p_order_id uuid) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  v_order public.orders := private.lock_shop_order(p_order_id);
begin
  if v_order.status <> 'pending' then
    raise exception 'Cette commande ne peut plus être acceptée';
  end if;
  update public.orders set status = 'accepted', accepted_at = now()
  where id = p_order_id
  returning * into v_order;
  return v_order;
end;
$$;

create function public.shop_mark_ready(p_order_id uuid) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  v_order public.orders := private.lock_shop_order(p_order_id);
begin
  if v_order.status <> 'accepted' then
    raise exception 'Acceptez d''abord la commande';
  end if;
  update public.orders set status = 'ready', ready_at = now()
  where id = p_order_id
  returning * into v_order;
  return v_order;
end;
$$;

-- Refus (en attente) ou annulation (rupture après acceptation, ou commande
-- prête qu'aucun livreur n'a encore prise). Motif obligatoire, montré au client.
create function public.shop_reject_order(p_order_id uuid, p_reason text) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  v_reason text := trim(coalesce(p_reason, ''));
  v_order public.orders;
begin
  if v_reason = '' then
    raise exception 'Indiquez le motif du refus';
  end if;
  if length(v_reason) > 300 then
    raise exception 'Motif trop long (300 caractères maximum)';
  end if;

  v_order := private.lock_shop_order(p_order_id);
  if not (
    v_order.status in ('pending', 'accepted')
    or (v_order.status = 'ready' and v_order.driver_id is null)
  ) then
    raise exception 'Cette commande ne peut plus être annulée par la boutique';
  end if;

  update public.orders
  set status = 'cancelled', cancelled_at = now(), cancel_reason = v_reason, cancelled_by = 'boutique'
  where id = p_order_id
  returning * into v_order;
  return v_order;
end;
$$;

revoke all on function public.shop_accept_order(uuid) from public, anon;
revoke all on function public.shop_mark_ready(uuid) from public, anon;
revoke all on function public.shop_reject_order(uuid, text) from public, anon;
grant execute on function public.shop_accept_order(uuid) to authenticated;
grant execute on function public.shop_mark_ready(uuid) to authenticated;
grant execute on function public.shop_reject_order(uuid, text) to authenticated;
