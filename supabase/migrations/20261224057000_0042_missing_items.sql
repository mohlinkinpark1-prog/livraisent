-- Produit manquant (demande de Momo, 24/12/2026).
-- La boutique signale ce qu'elle n'a plus ; signaler sur une commande en attente
-- l'accepte. Le client garde le reste ou annule. Rien ne part avant sa réponse.
alter table public.order_items add column missing boolean not null default false;
alter table public.orders add column missing_asked_at timestamptz;

create function public.shop_report_missing(p_order_id uuid, p_item_ids uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_order public.orders := private.lock_shop_order(p_order_id);
begin
  if v_order.status not in ('pending', 'accepted') then
    raise exception 'Cette commande est déjà prête';
  end if;
  if v_order.missing_asked_at is not null then
    raise exception 'Le client n''a pas encore répondu';
  end if;
  update public.order_items set missing = true where order_id = p_order_id and id = any (p_item_ids);
  if not found then
    raise exception 'Choisissez au moins un produit';
  end if;
  if not exists (select 1 from public.order_items where order_id = p_order_id and not missing) then
    raise exception 'Il ne reste aucun produit : annulez plutôt la commande';
  end if;
  update public.orders
  set missing_asked_at = now(), status = 'accepted', accepted_at = coalesce(accepted_at, now())
  where id = p_order_id;
end;
$$;

create function public.customer_answer_missing(p_order_id uuid, p_continue boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_order public.orders;
  v_subtotal integer;
  v_platform integer;
begin
  select * into v_order from public.orders
  where id = p_order_id and customer_id = auth.uid() and status = 'accepted' and missing_asked_at is not null
  for update;
  if not found then
    raise exception 'Cette question n''attend plus de réponse';
  end if;
  if not coalesce(p_continue, false) then
    update public.orders
    set status = 'cancelled', cancelled_by = 'client', cancelled_at = now(), missing_asked_at = null,
        cancel_reason = 'Un produit manquait : le client a annulé'
    where id = p_order_id;
    return;
  end if;
  delete from public.order_items where order_id = p_order_id and missing;
  select sum(line_total_dzd) into v_subtotal from public.order_items where order_id = p_order_id;
  -- Même taux de commission qu'à la commande
  v_platform := round(v_order.platform_amount_dzd::numeric * v_subtotal / v_order.subtotal_dzd);
  update public.orders
  set missing_asked_at = null, subtotal_dzd = v_subtotal, platform_amount_dzd = v_platform,
      shop_amount_dzd = v_subtotal - v_platform, total_dzd = v_subtotal + delivery_fee_dzd - delivery_discount_dzd
  where id = p_order_id;
end;
$$;

create function private.wait_missing_answer() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'Attendez la réponse du client sur le produit manquant';
end;
$$;
create trigger orders_wait_missing_answer before update of status on public.orders
  for each row when (new.status = 'ready' and new.missing_asked_at is not null)
  execute function private.wait_missing_answer();

revoke all on function private.wait_missing_answer() from public, anon, authenticated;
revoke all on function public.shop_report_missing(uuid, uuid[]), public.customer_answer_missing(uuid, boolean) from public, anon;
grant execute on function public.shop_report_missing(uuid, uuid[]), public.customer_answer_missing(uuid, boolean) to authenticated;
