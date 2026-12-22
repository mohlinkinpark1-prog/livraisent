-- Points à recharger (choix de Momo, 22/12/2026). Les boutiques et les livreurs
-- paient Wassalli en points, le client ne paie jamais.
--   1 point = 10 DA, 1 point par tranche entière de 100 DA (minimum 1) :
--   la boutique sur ses produits, le livreur sur le prix de sa livraison.
--   30 jours d'essai gratuits, puis recharge en espèces ou par BaridiMob,
--   confirmée par l'admin. La commission en pourcentage disparaît.

-- ---------------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------------
create table public.points_accounts (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  balance integer not null default 0,
  trial_ends_at timestamptz not null,
  created_at timestamptz not null default now()
);

-- Historique : jamais modifié ni effacé, le solde est la somme des mouvements
create table public.points_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('recharge', 'order', 'adjustment')),
  points integer not null,                              -- mouvement réel (négatif = retiré, 0 pendant l'essai)
  cost integer check (cost is null or cost > 0),        -- coût normal de la commande, même pendant l'essai
  amount_dzd integer check (amount_dzd is null or amount_dzd > 0),
  order_id uuid references public.orders (id) on delete set null,
  note text check (note is null or length(note) <= 300),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index points_entries_user_idx on public.points_entries (user_id, created_at desc);
create unique index points_entries_order_once on public.points_entries (order_id, user_id) where kind = 'order';

-- Recharges proposées
create table public.points_packs (
  amount_dzd integer primary key check (amount_dzd > 0),
  points integer not null check (points > 0)
);
insert into public.points_packs (amount_dzd, points) values (500, 50), (1000, 100), (2000, 210), (5000, 550);

create table public.recharge_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  amount_dzd integer not null check (amount_dzd > 0),
  points integer not null check (points > 0),           -- figés au moment de la demande
  method text not null check (method in ('baridimob', 'especes')),
  reference text check (reference is null or length(reference) <= 100),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  note text check (note is null or length(note) <= 300),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles (id) on delete set null
);
create unique index recharge_requests_one_pending on public.recharge_requests (user_id) where status = 'pending';

alter table public.points_accounts enable row level security;
alter table public.points_entries enable row level security;
alter table public.points_packs enable row level security;
alter table public.recharge_requests enable row level security;
revoke all on public.points_accounts, public.points_entries, public.points_packs, public.recharge_requests from anon, authenticated;
grant select on public.points_accounts, public.points_entries, public.points_packs, public.recharge_requests to authenticated;

create policy "points: son compte ou admin" on public.points_accounts
  for select to authenticated using (user_id = (select auth.uid()) or private.is_admin());
create policy "points: son historique ou admin" on public.points_entries
  for select to authenticated using (user_id = (select auth.uid()) or private.is_admin());
create policy "points: recharges proposées" on public.points_packs
  for select to authenticated using (true);
create policy "points: ses demandes ou admin" on public.recharge_requests
  for select to authenticated using (user_id = (select auth.uid()) or private.is_admin());

insert into public.platform_settings (key, value) values
  ('points_trial_days', '30'),
  ('points_payment_info', '')      -- où payer (RIP BaridiMob, téléphone) : saisi par l'admin
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- 2. Calculs
-- ---------------------------------------------------------------------------
create function private.points_cost(p_amount_dzd integer) returns integer
language sql immutable set search_path = '' as $$
  select greatest(1, p_amount_dzd / 100);
$$;

-- Points des commandes acceptées après l'essai et pas encore livrées
create function private.points_reserved(p_user uuid, p_trial_ends_at timestamptz) returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select sum(private.points_cost(o.subtotal_dzd))
    from public.orders o join public.shops s on s.id = o.shop_id
    where s.owner_id = p_user and o.kind = 'shop'
      and o.status in ('accepted', 'ready', 'assigned', 'picked_up') and o.accepted_at >= p_trial_ends_at
  ), 0)::integer + coalesce((
    select sum(private.points_cost(o.delivery_fee_dzd))
    from public.orders o
    where o.driver_id = p_user and o.status in ('assigned', 'picked_up') and o.assigned_at >= p_trial_ends_at
  ), 0)::integer;
$$;

-- Peut-il accepter une commande de plus ? Oui pendant l'essai, puis tant qu'il
-- reste au moins un point libre : le découvert ne dépasse jamais une commande.
create function private.has_points(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select a.trial_ends_at > now() or a.balance - private.points_reserved(a.user_id, a.trial_ends_at) > 0
    from public.points_accounts a where a.user_id = p_user
  ), true);
$$;

revoke all on function private.points_cost(integer) from public, anon, authenticated;
revoke all on function private.points_reserved(uuid, timestamptz) from public, anon, authenticated;
revoke all on function private.has_points(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Ouverture du compte et essai : à la création de la boutique, ou quand le
--    livreur est validé. Un seul essai par numéro de téléphone et par métier.
-- ---------------------------------------------------------------------------
create function private.open_points_account(p_user uuid, p_reused boolean) returns void
language sql security definer set search_path = '' as $$
  insert into public.points_accounts (user_id, trial_ends_at)
  values (p_user, case when p_reused then now() else now() + make_interval(days =>
    coalesce((select value::integer from public.platform_settings where key = 'points_trial_days'), 30)) end)
  on conflict (user_id) do nothing;
$$;
revoke all on function private.open_points_account(uuid, boolean) from public, anon, authenticated;

create function private.shop_points_account() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.open_points_account(new.owner_id, new.phone is not null and exists (
    select 1 from public.shops s join public.points_accounts a on a.user_id = s.owner_id
    where s.phone = new.phone and s.id <> new.id
  ));
  return new;
end;
$$;
create trigger shops_open_points_account after insert on public.shops
  for each row execute function private.shop_points_account();

create function private.driver_points_account() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.verification_status = 'approved' then
    perform private.open_points_account(new.id, exists (
      select 1 from public.profiles me
      join public.profiles p on p.phone = me.phone and p.id <> me.id and p.role = 'livreur'
      join public.points_accounts a on a.user_id = p.id
      where me.id = new.id
    ));
  end if;
  return new;
end;
$$;
create trigger driver_profiles_open_points_account
  after insert or update of verification_status on public.driver_profiles
  for each row execute function private.driver_points_account();

-- Comptes déjà inscrits : leurs 30 jours commencent maintenant
select private.open_points_account(owner_id, false) from public.shops;
select private.open_points_account(id, false) from public.driver_profiles where verification_status = 'approved';

-- ---------------------------------------------------------------------------
-- 4. Vie des commandes
-- ---------------------------------------------------------------------------
-- Une boutique sans point ne reçoit plus de commande…
create function private.guard_order_points() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.shop_id is not null
     and not private.has_points((select owner_id from public.shops where id = new.shop_id)) then
    raise exception 'Cette boutique ne prend pas de commande pour le moment';
  end if;
  return new;
end;
$$;
create trigger orders_guard_points before insert on public.orders
  for each row execute function private.guard_order_points();

-- … et n'en accepte plus. Un livreur sans point ne prend plus de course.
-- Le verrou sur le compte empêche deux acceptations simultanées de passer.
create function private.guard_accept_points() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid;
begin
  if new.kind = 'shop' and old.status = 'pending' and new.status = 'accepted' then
    select owner_id into v_owner from public.shops where id = new.shop_id;
    perform 1 from public.points_accounts where user_id = v_owner for update;
    if not private.has_points(v_owner) then
      raise exception 'Vous n''avez plus assez de points : rechargez pour continuer';
    end if;
  end if;
  if old.driver_id is null and new.driver_id is not null then
    perform 1 from public.points_accounts where user_id = new.driver_id for update;
    if not private.has_points(new.driver_id) then
      if auth.uid() = new.driver_id then
        raise exception 'Vous n''avez plus assez de points : rechargez pour continuer';
      end if;
      raise exception 'Ce livreur n''est plus disponible'; -- vu par le client (contre-offre)
    end if;
  end if;
  return new;
end;
$$;
create trigger orders_guard_accept_points before update of status, driver_id on public.orders
  for each row execute function private.guard_accept_points();

create function private.guard_counter_offer_points() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not private.has_points(new.driver_id) then
    raise exception 'Vous n''avez plus assez de points : rechargez pour continuer';
  end if;
  return new;
end;
$$;
create trigger fee_counter_offers_guard_points before insert on public.fee_counter_offers
  for each row execute function private.guard_counter_offer_points();

-- Une commande livrée retire ses points. Pendant l'essai, 0 point est retiré
-- mais le coût est noté. Compte l'heure d'acceptation, pas celle de livraison.
create function private.charge_points(p_user uuid, p_order uuid, p_cost integer, p_accepted_at timestamptz)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_trial_ends timestamptz;
  v_points integer;
begin
  select trial_ends_at into v_trial_ends from public.points_accounts where user_id = p_user for update;
  if not found then
    return;
  end if;
  v_points := case when p_accepted_at < v_trial_ends then 0 else -p_cost end;
  insert into public.points_entries (user_id, kind, points, cost, order_id)
  values (p_user, 'order', v_points, p_cost, p_order)
  on conflict (order_id, user_id) where kind = 'order' do nothing;
  if found and v_points <> 0 then
    update public.points_accounts set balance = balance + v_points where user_id = p_user;
  end if;
end;
$$;
revoke all on function private.charge_points(uuid, uuid, integer, timestamptz) from public, anon, authenticated;

create function private.close_shop_without_points(p_owner uuid) returns void
language sql security definer set search_path = '' as $$
  update public.shops set is_open = false
  where owner_id = p_owner and is_open and not private.has_points(p_owner);
$$;
revoke all on function private.close_shop_without_points(uuid) from public, anon, authenticated;

create function private.settle_order_points() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid;
begin
  if new.kind = 'shop' then
    select owner_id into v_owner from public.shops where id = new.shop_id;
  end if;
  if new.status = 'delivered' then
    if v_owner is not null then
      perform private.charge_points(v_owner, new.id, private.points_cost(new.subtotal_dzd), coalesce(new.accepted_at, new.created_at));
    end if;
    if new.driver_id is not null then
      perform private.charge_points(new.driver_id, new.id, private.points_cost(new.delivery_fee_dzd), coalesce(new.assigned_at, new.created_at));
    end if;
  end if;
  if v_owner is not null and new.status in ('accepted', 'delivered') then
    perform private.close_shop_without_points(v_owner);
  end if;
  return null;
end;
$$;
create trigger orders_settle_points after update of status on public.orders
  for each row when (old.status is distinct from new.status) execute function private.settle_order_points();

-- Sans point, la boutique reste fermée : le client ne commande pas pour rien
create function private.guard_shop_open_points() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.is_open and not old.is_open and not private.has_points(new.owner_id) then
    raise exception 'Vous n''avez plus assez de points : rechargez pour continuer';
  end if;
  return new;
end;
$$;
create trigger shops_guard_open_points before update of is_open on public.shops
  for each row execute function private.guard_shop_open_points();

-- Fin d'essai sans recharge : la boutique se ferme d'elle-même
create function private.close_shops_without_points() returns void
language sql security definer set search_path = '' as $$
  update public.shops set is_open = false where is_open and not private.has_points(owner_id);
$$;
revoke all on function private.close_shops_without_points() from public, anon, authenticated;

revoke all on function private.shop_points_account(), private.driver_points_account(), private.guard_order_points(),
  private.guard_accept_points(), private.guard_counter_offer_points(), private.settle_order_points(),
  private.guard_shop_open_points() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('wassalli-points-close-shops', '*/5 * * * *', 'select private.close_shops_without_points()');
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Côté boutique et livreur
-- ---------------------------------------------------------------------------
create function public.get_my_points()
returns table (balance integer, reserved integer, trial_ends_at timestamptz, can_accept boolean)
language sql stable security definer set search_path = '' as $$
  select a.balance, private.points_reserved(a.user_id, a.trial_ends_at), a.trial_ends_at, private.has_points(a.user_id)
  from public.points_accounts a where a.user_id = auth.uid();
$$;

create function public.request_recharge(p_amount_dzd integer, p_method text, p_reference text default null)
returns public.recharge_requests
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_points integer;
  v_ref text := nullif(trim(coalesce(p_reference, '')), '');
  v_req public.recharge_requests;
begin
  if v_uid is null then
    raise exception 'Connexion requise';
  end if;
  if not exists (
    select 1 from public.points_accounts a join public.profiles p on p.id = a.user_id
    where a.user_id = v_uid and p.is_active
  ) then
    raise exception 'Réservé aux boutiques et aux livreurs';
  end if;
  select points into v_points from public.points_packs where amount_dzd = p_amount_dzd;
  if not found then
    raise exception 'Choisissez une recharge de la liste';
  end if;
  if p_method is null or p_method not in ('baridimob', 'especes') then
    raise exception 'Choisissez un moyen de paiement';
  end if;
  if length(v_ref) > 100 then
    raise exception 'Référence trop longue (100 caractères maximum)';
  end if;
  if p_method = 'baridimob' and v_ref is null then
    raise exception 'Indiquez la référence de votre paiement BaridiMob';
  end if;
  begin
    insert into public.recharge_requests (user_id, amount_dzd, points, method, reference)
    values (v_uid, p_amount_dzd, v_points, p_method, v_ref)
    returning * into v_req;
  exception when unique_violation then
    raise exception 'Vous avez déjà une demande en attente';
  end;
  return v_req;
end;
$$;

create function public.cancel_recharge_request() returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.recharge_requests set status = 'cancelled', reviewed_at = now()
  where user_id = auth.uid() and status = 'pending';
  if not found then
    raise exception 'Aucune demande en attente';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Côté admin
-- ---------------------------------------------------------------------------
create function private.add_points(p_user uuid, p_kind text, p_points integer, p_amount_dzd integer, p_note text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.points_accounts set balance = balance + p_points where user_id = p_user;
  if not found then
    raise exception 'Ce compte n''a pas encore de points : boutique ou livreur validé seulement';
  end if;
  insert into public.points_entries (user_id, kind, points, amount_dzd, note, created_by)
  values (p_user, p_kind, p_points, p_amount_dzd, p_note, auth.uid());
end;
$$;
revoke all on function private.add_points(uuid, text, integer, integer, text) from public, anon, authenticated;

-- Confirmer (argent reçu) ou refuser une demande de recharge
create function public.admin_review_recharge(p_request_id uuid, p_approve boolean, p_note text default null)
returns public.recharge_requests
language plpgsql security definer set search_path = '' as $$
declare
  v_note text := nullif(trim(coalesce(p_note, '')), '');
  v_req public.recharge_requests;
begin
  perform private.assert_admin();
  if p_approve is null then
    raise exception 'Choix invalide';
  end if;
  if not p_approve and v_note is null then
    raise exception 'Indiquez le motif du refus';
  end if;
  if length(v_note) > 300 then
    raise exception 'Motif trop long (300 caractères maximum)';
  end if;
  update public.recharge_requests
  set status = case when p_approve then 'approved' else 'rejected' end,
      note = v_note, reviewed_at = now(), reviewed_by = auth.uid()
  where id = p_request_id and status = 'pending'
  returning * into v_req;
  if not found then
    raise exception 'Cette demande est déjà traitée';
  end if;
  if p_approve then
    perform private.add_points(v_req.user_id, 'recharge', v_req.points, v_req.amount_dzd, v_req.reference);
  end if;
  return v_req;
end;
$$;

-- Recharge payée en main propre, sans demande dans l'application
create function public.admin_recharge_points(p_user_id uuid, p_amount_dzd integer, p_note text default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_points integer;
begin
  perform private.assert_admin();
  select points into v_points from public.points_packs where amount_dzd = p_amount_dzd;
  if not found then
    raise exception 'Choisissez une recharge de la liste';
  end if;
  perform private.add_points(p_user_id, 'recharge', v_points, p_amount_dzd, nullif(trim(coalesce(p_note, '')), ''));
end;
$$;

-- Corriger un solde à la main (geste commercial, erreur) : motif obligatoire
create function public.admin_adjust_points(p_user_id uuid, p_points integer, p_note text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_note text := nullif(trim(coalesce(p_note, '')), '');
begin
  perform private.assert_admin();
  if p_points is null or p_points = 0 or abs(p_points) > 10000 then
    raise exception 'Nombre de points invalide';
  end if;
  if v_note is null then
    raise exception 'Indiquez le motif de la correction';
  end if;
  perform private.add_points(p_user_id, 'adjustment', p_points, null, v_note);
end;
$$;

-- Prolonger l'essai (boutique ou livreur sans commande pendant son mois)
create function public.admin_extend_trial(p_user_id uuid, p_days integer)
returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  v_end timestamptz;
begin
  perform private.assert_admin();
  if p_days is null or p_days not between 1 and 90 then
    raise exception 'Entre 1 et 90 jours';
  end if;
  update public.points_accounts
  set trial_ends_at = greatest(trial_ends_at, now()) + make_interval(days => p_days)
  where user_id = p_user_id
  returning trial_ends_at into v_end;
  if not found then
    raise exception 'Ce compte n''a pas encore de points : boutique ou livreur validé seulement';
  end if;
  return v_end;
end;
$$;

revoke all on function public.get_my_points(), public.request_recharge(integer, text, text), public.cancel_recharge_request(),
  public.admin_review_recharge(uuid, boolean, text), public.admin_recharge_points(uuid, integer, text),
  public.admin_adjust_points(uuid, integer, text), public.admin_extend_trial(uuid, integer) from public, anon;
grant execute on function public.get_my_points(), public.request_recharge(integer, text, text), public.cancel_recharge_request(),
  public.admin_review_recharge(uuid, boolean, text), public.admin_recharge_points(uuid, integer, text),
  public.admin_adjust_points(uuid, integer, text), public.admin_extend_trial(uuid, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- 7. Fin de la commission. Sans ce réglage, create_order compte 0 : la boutique
--    reçoit tout le prix de ses produits.
-- ---------------------------------------------------------------------------
delete from public.platform_settings where key = 'platform_commission_pct';

drop function public.admin_update_pricing(integer, integer, integer, numeric);
create function public.admin_update_pricing(p_suggested_fee_dzd integer, p_min_fee_dzd integer, p_max_fee_dzd integer)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.assert_admin();
  if p_min_fee_dzd is null or p_suggested_fee_dzd is null or p_max_fee_dzd is null
     or p_min_fee_dzd < 1 or p_min_fee_dzd > p_suggested_fee_dzd or p_suggested_fee_dzd > p_max_fee_dzd
     or p_max_fee_dzd > 100000 then
    raise exception 'Prix invalides : il faut minimum ≤ conseillé ≤ maximum';
  end if;
  insert into public.platform_settings (key, value) values
    ('delivery_fee_dzd', p_suggested_fee_dzd::text),
    ('delivery_fee_min_dzd', p_min_fee_dzd::text),
    ('delivery_fee_max_dzd', p_max_fee_dzd::text)
  on conflict (key) do update set value = excluded.value;
end;
$$;
revoke all on function public.admin_update_pricing(integer, integer, integer) from public, anon;
grant execute on function public.admin_update_pricing(integer, integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- 8. Correction : la boutique ne pouvait pas enregistrer ses horaires (droit oublié en 0022)
-- ---------------------------------------------------------------------------
grant update (opening_hours) on public.shops to authenticated;
