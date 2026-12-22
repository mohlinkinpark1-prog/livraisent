-- Confirmation des clients sans compte par WhatsApp (choix de Momo, 22/12/2026).
-- Un invité donne un numéro que personne n'a vérifié. Il envoie donc un message
-- WhatsApp à Wassalli ; l'admin confirme, ou bien le livreur de la course une
-- fois que le client lui a répondu. D'ici là, la course peut être prise mais le
-- livreur ne peut ni acheter ni récupérer : il n'avance pas d'argent pour rien.
-- La confirmation vaut pour les commandes suivantes, tant que le numéro ne change pas.

create table public.client_confirmations (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  phone text not null,
  confirmed_by uuid references public.profiles (id) on delete set null,
  confirmed_at timestamptz not null default now()
);
-- Aucune policy : seules les fonctions ci-dessous y touchent
alter table public.client_confirmations enable row level security;
revoke all on public.client_confirmations from anon, authenticated;

-- Les commandes déjà passées ne sont pas concernées (false)
alter table public.orders add column needs_confirmation boolean not null default false;

create function private.set_needs_confirmation() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.needs_confirmation := private.is_guest(new.customer_id) and not exists (
    select 1 from public.client_confirmations c
    join public.profiles p on p.id = c.user_id and p.phone = c.phone
    where c.user_id = new.customer_id
  );
  return new;
end;
$$;
create trigger orders_set_needs_confirmation before insert on public.orders
  for each row execute function private.set_needs_confirmation();

create function private.guard_unconfirmed_client() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.needs_confirmation and (
    (new.status = 'picked_up' and old.status <> 'picked_up')
    or (new.purchase_amount_dzd is not null and old.purchase_amount_dzd is null)
  ) then
    raise exception 'Client pas encore confirmé : attendez sa réponse avant d''acheter ou de récupérer';
  end if;
  return new;
end;
$$;
create trigger orders_guard_unconfirmed_client before update of status, purchase_amount_dzd on public.orders
  for each row execute function private.guard_unconfirmed_client();

revoke all on function private.set_needs_confirmation(), private.guard_unconfirmed_client() from public, anon, authenticated;

-- Confirme le client d'une commande et débloque toutes ses commandes en attente.
-- Renvoie les commandes débloquées (pour prévenir leur livreur).
create function public.confirm_client(p_order_id uuid) returns setof uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_order public.orders;
  v_phone text;
begin
  select * into v_order from public.orders where id = p_order_id;
  if not found or auth.uid() is null
     or not (private.is_admin() or (v_order.driver_id is not distinct from auth.uid() and v_order.status = 'assigned')) then
    raise exception 'Commande introuvable';
  end if;
  if not v_order.needs_confirmation then
    return; -- déjà confirmé entre-temps
  end if;
  select phone into v_phone from public.profiles where id = v_order.customer_id;
  if v_phone is null then
    raise exception 'Ce client n''a pas de numéro de téléphone';
  end if;
  insert into public.client_confirmations (user_id, phone, confirmed_by)
  values (v_order.customer_id, v_phone, auth.uid())
  on conflict (user_id) do update
    set phone = excluded.phone, confirmed_by = excluded.confirmed_by, confirmed_at = now();
  return query
    update public.orders set needs_confirmation = false
    where customer_id = v_order.customer_id and needs_confirmation
    returning id;
end;
$$;
revoke all on function public.confirm_client(uuid) from public, anon;
grant execute on function public.confirm_client(uuid) to authenticated;
