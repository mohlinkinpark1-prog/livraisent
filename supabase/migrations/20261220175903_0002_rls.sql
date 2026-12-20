-- Livraisent : règles d'accès (RLS) par rôle
-- Principe : RLS sur toutes les tables, écritures sensibles uniquement via des
-- fonctions security definer (tâches 3, 7, 10, 12, 13, 16).

-- ---------------------------------------------------------------------------
-- RLS partout
-- ---------------------------------------------------------------------------
alter table platform_settings  enable row level security;
alter table profiles           enable row level security;
alter table shops              enable row level security;
alter table products           enable row level security;
alter table driver_profiles    enable row level security;
alter table orders             enable row level security;
alter table order_items        enable row level security;
alter table delivery_codes     enable row level security;
alter table order_offers       enable row level security;
alter table order_tracking     enable row level security;
alter table push_subscriptions enable row level security;

-- ---------------------------------------------------------------------------
-- Droits de table : Supabase accorde tout à anon/authenticated par défaut.
-- On retire les écritures qui ne doivent passer que par des RPC, et on limite
-- les colonnes modifiables.
-- ---------------------------------------------------------------------------
revoke insert, update, delete on
  platform_settings, profiles, shops, driver_profiles, orders, order_items,
  delivery_codes, order_offers
from anon, authenticated;
revoke insert, update, delete on products, order_tracking, push_subscriptions from anon;

-- Colonnes modifiables par l'utilisateur lui-même (jamais le rôle ni is_active)
grant update (full_name, phone) on profiles to authenticated;
grant update (name, description, address, lat, lng, phone, is_open) on shops to authenticated;
grant update (is_online, current_lat, current_lng, last_seen_at) on driver_profiles to authenticated;
-- Réglages : écriture admin (la policy vérifie is_admin)
grant update (value) on platform_settings to authenticated;

-- ---------------------------------------------------------------------------
-- Helpers (security definer : lisent les tables sans repasser par la RLS,
-- ce qui évite les récursions entre policies)
-- ---------------------------------------------------------------------------
create function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from profiles
    where id = auth.uid() and role = 'admin' and is_active
  );
$$;

create function is_active_driver() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from profiles p
    join driver_profiles d on d.id = p.id
    where p.id = auth.uid() and p.role = 'livreur' and p.is_active and d.is_active
  );
$$;

create function owns_shop(p_shop_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from shops
    where id = p_shop_id and owner_id = auth.uid()
  );
$$;

create function is_order_customer(p_order_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from orders
    where id = p_order_id and customer_id = auth.uid()
  );
$$;

create function is_order_shop(p_order_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from orders o
    join shops s on s.id = o.shop_id
    where o.id = p_order_id and s.owner_id = auth.uid()
  );
$$;

create function is_order_driver(p_order_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from orders
    where id = p_order_id and driver_id = auth.uid()
  );
$$;

-- Course ouverte visible par un livreur actif (statut prêt, sans livreur)
create function is_open_course(p_order_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from orders
    where id = p_order_id and status = 'ready' and driver_id is null
  ) and is_active_driver();
$$;

create function can_see_order(p_order_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_admin()
      or is_order_customer(p_order_id)
      or is_order_shop(p_order_id)
      or is_order_driver(p_order_id)
      or is_open_course(p_order_id);
$$;

revoke all on function
  is_admin(), is_active_driver(), owns_shop(uuid), is_order_customer(uuid),
  is_order_shop(uuid), is_order_driver(uuid), is_open_course(uuid), can_see_order(uuid)
from public;
grant execute on function
  is_admin(), is_active_driver(), owns_shop(uuid), is_order_customer(uuid),
  is_order_shop(uuid), is_order_driver(uuid), is_open_course(uuid), can_see_order(uuid)
to anon, authenticated;

-- ---------------------------------------------------------------------------
-- platform_settings : lecture publique, écriture admin
-- ---------------------------------------------------------------------------
create policy "settings: lecture publique" on platform_settings
  for select using (true);
create policy "settings: modification admin" on platform_settings
  for update to authenticated using (is_admin()) with check (is_admin());

-- ---------------------------------------------------------------------------
-- profiles : soi-même ou admin
-- ---------------------------------------------------------------------------
create policy "profiles: lecture soi-même ou admin" on profiles
  for select to authenticated using (id = auth.uid() or is_admin());
create policy "profiles: modification de soi" on profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- ---------------------------------------------------------------------------
-- shops : boutiques actives publiques ; propriétaire et admin
-- ---------------------------------------------------------------------------
create policy "shops: lecture publique des actives" on shops
  for select using (is_active or owner_id = auth.uid() or is_admin());
create policy "shops: modification par le propriétaire" on shops
  for update to authenticated
  using (owner_id = auth.uid() and is_active)
  with check (owner_id = auth.uid() and is_active);

-- ---------------------------------------------------------------------------
-- products : disponibles et boutique active = public ; propriétaire et admin
-- ---------------------------------------------------------------------------
create policy "products: lecture publique" on products
  for select using (
    (is_available and exists (select 1 from shops s where s.id = shop_id and s.is_active))
    or owns_shop(shop_id)
    or is_admin()
  );
create policy "products: ajout par la boutique" on products
  for insert to authenticated
  with check (exists (
    select 1 from shops s where s.id = shop_id and s.owner_id = auth.uid() and s.is_active
  ));
create policy "products: modification par la boutique" on products
  for update to authenticated
  using (owns_shop(shop_id))
  with check (exists (
    select 1 from shops s where s.id = shop_id and s.owner_id = auth.uid() and s.is_active
  ));
create policy "products: suppression par la boutique" on products
  for delete to authenticated using (owns_shop(shop_id));
create policy "products: admin" on products
  for all to authenticated using (is_admin()) with check (is_admin());

-- ---------------------------------------------------------------------------
-- driver_profiles : soi-même ou admin
-- ---------------------------------------------------------------------------
create policy "drivers: lecture soi-même ou admin" on driver_profiles
  for select to authenticated using (id = auth.uid() or is_admin());
create policy "drivers: position et disponibilité de soi" on driver_profiles
  for update to authenticated
  using (id = auth.uid() and is_active)
  with check (id = auth.uid() and is_active);

-- ---------------------------------------------------------------------------
-- orders : parties prenantes, admin, et courses prêtes pour livreurs actifs
-- (aucune écriture directe : tout passe par les RPC)
-- ---------------------------------------------------------------------------
create policy "orders: lecture par les parties prenantes" on orders
  for select to authenticated using (
    customer_id = auth.uid()
    or driver_id = auth.uid()
    or owns_shop(shop_id)
    or is_admin()
    or (status = 'ready' and driver_id is null and is_active_driver())
  );

create policy "order_items: lecture si commande visible" on order_items
  for select to authenticated using (can_see_order(order_id));

-- ---------------------------------------------------------------------------
-- delivery_codes : client de la commande et admin uniquement.
-- Aucune policy pour les livreurs ni les boutiques.
-- ---------------------------------------------------------------------------
create policy "delivery_codes: client et admin" on delivery_codes
  for select to authenticated using (is_order_customer(order_id) or is_admin());

-- ---------------------------------------------------------------------------
-- order_offers : le livreur concerné et l'admin
-- ---------------------------------------------------------------------------
create policy "offers: livreur concerné" on order_offers
  for select to authenticated using (driver_id = auth.uid() or is_admin());

-- ---------------------------------------------------------------------------
-- order_tracking : lecture par les parties prenantes ;
-- écriture par le livreur assigné pendant la course
-- ---------------------------------------------------------------------------
create policy "tracking: lecture" on order_tracking
  for select to authenticated using (
    is_order_customer(order_id) or is_order_shop(order_id)
    or is_order_driver(order_id) or is_admin()
  );
create policy "tracking: ajout par le livreur assigné" on order_tracking
  for insert to authenticated with check (
    driver_id = auth.uid()
    and exists (
      select 1 from orders o
      where o.id = order_id and o.driver_id = auth.uid()
        and o.status in ('assigned', 'picked_up')
    )
  );
create policy "tracking: mise à jour par le livreur assigné" on order_tracking
  for update to authenticated
  using (driver_id = auth.uid())
  with check (
    driver_id = auth.uid()
    and exists (
      select 1 from orders o
      where o.id = order_id and o.driver_id = auth.uid()
        and o.status in ('assigned', 'picked_up')
    )
  );

-- ---------------------------------------------------------------------------
-- push_subscriptions : son propriétaire
-- ---------------------------------------------------------------------------
create policy "push: lecture de ses abonnements" on push_subscriptions
  for select to authenticated using (user_id = auth.uid());
create policy "push: ajout de ses abonnements" on push_subscriptions
  for insert to authenticated with check (user_id = auth.uid());
create policy "push: suppression de ses abonnements" on push_subscriptions
  for delete to authenticated using (user_id = auth.uid());
