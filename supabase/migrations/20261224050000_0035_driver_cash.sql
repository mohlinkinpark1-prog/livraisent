-- Caisse du livreur (demande de Momo, 24/12/2026).
-- Le livreur encaisse tout le total en espèces, garde sa livraison et doit le reste
-- à la boutique (shop_amount_dzd). C'est la boutique qui confirme avoir reçu
-- l'argent : le livreur ne peut pas effacer lui-même ce qu'il doit. L'admin peut
-- confirmer à sa place (boutique fermée, oubli).

alter table public.orders
  add column shop_paid_at timestamptz,
  add column shop_paid_by uuid references public.profiles (id) on delete set null;

-- Les commandes livrées avant ce suivi sont considérées comme déjà réglées
update public.orders set shop_paid_at = delivered_at where status = 'delivered' and kind = 'shop';

create index orders_shop_unpaid_idx on public.orders (driver_id, shop_id)
  where status = 'delivered' and kind = 'shop' and shop_paid_at is null;

-- Confirme l'argent reçu pour ces commandes ; renvoie le montant confirmé.
create function public.confirm_shop_payment(p_order_ids uuid[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_admin boolean := private.is_admin();
  v_total integer;
begin
  if auth.uid() is null then
    raise exception 'Connexion requise';
  end if;
  with paid as (
    update public.orders o
    set shop_paid_at = now(), shop_paid_by = auth.uid()
    where o.id = any (p_order_ids)
      and o.status = 'delivered' and o.kind = 'shop' and o.shop_paid_at is null
      and (v_admin or exists (
        select 1 from public.shops s join public.profiles p on p.id = s.owner_id
        where s.id = o.shop_id and s.owner_id = auth.uid() and p.is_active
      ))
    returning o.shop_amount_dzd
  )
  select sum(shop_amount_dzd)::integer into v_total from paid;
  if v_total is null then
    raise exception 'Cet argent est déjà confirmé';
  end if;
  return v_total;
end;
$$;
revoke all on function public.confirm_shop_payment(uuid[]) from public, anon;
grant execute on function public.confirm_shop_payment(uuid[]) to authenticated;

-- Un livreur ne supprime pas son compte tant qu'il doit de l'argent à une boutique
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'Connexion requise';
  end if;
  if exists (select 1 from public.profiles where id = auth.uid() and (role = 'admin' or not is_active)) then
    raise exception 'Contactez l''équipe Wassalli pour supprimer ce compte';
  end if;
  if exists (
    select 1 from public.orders
    where driver_id = auth.uid() and status = 'delivered' and kind = 'shop' and shop_paid_at is null
  ) then
    raise exception 'Remettez d''abord aux boutiques l''argent de vos courses';
  end if;
  perform private.erase_account(auth.uid());
end;
$$;
