-- Vitesse : règles d'accès évaluées une fois par requête au lieu d'une fois par
-- ligne, index manquants, et recherche qui ignore les accents.

-- ---------------------------------------------------------------------------
-- 1. Règles d'accès : mêmes droits, « (select …) » pour ne calculer qu'une fois.
-- ---------------------------------------------------------------------------
alter policy "orders: lecture par les parties prenantes" on public.orders using (
  customer_id = (select auth.uid())
  or driver_id = (select auth.uid())
  or private.owns_shop(shop_id)
  or (select private.is_admin())
  or (status = 'ready' and driver_id is null and (select private.is_active_driver()))
);
alter policy "delivery_codes: client et admin" on public.delivery_codes
  using (private.is_order_customer(order_id) or (select private.is_admin()));
alter policy "drivers: lecture soi-même ou admin" on public.driver_profiles
  using (id = (select auth.uid()) or (select private.is_admin()));
alter policy "drivers: position et disponibilité de soi" on public.driver_profiles
  using (id = (select auth.uid()) and is_active) with check (id = (select auth.uid()) and is_active);
alter policy "messages: lecture client, livreur, admin" on public.order_messages
  using (private.is_order_party(order_id) or (select private.is_admin()));
alter policy "offers: livreur concerné" on public.order_offers
  using (driver_id = (select auth.uid()) or (select private.is_admin()));
alter policy "tracking: ajout par le livreur assigné" on public.order_tracking with check (
  driver_id = (select auth.uid()) and exists (
    select 1 from public.orders o
    where o.id = order_id and o.driver_id = (select auth.uid()) and o.status in ('assigned', 'picked_up'))
);
alter policy "tracking: mise à jour par le livreur assigné" on public.order_tracking
  using (driver_id = (select auth.uid())) with check (
  driver_id = (select auth.uid()) and exists (
    select 1 from public.orders o
    where o.id = order_id and o.driver_id = (select auth.uid()) and o.status in ('assigned', 'picked_up'))
);
alter policy "settings: modification admin" on public.platform_settings
  using ((select private.is_admin())) with check ((select private.is_admin()));
alter policy "points: son compte ou admin" on public.points_accounts
  using (user_id = (select auth.uid()) or (select private.is_admin()));
alter policy "points: son historique ou admin" on public.points_entries
  using (user_id = (select auth.uid()) or (select private.is_admin()));
alter policy "points: ses demandes ou admin" on public.recharge_requests
  using (user_id = (select auth.uid()) or (select private.is_admin()));
alter policy "profiles: lecture soi-même ou admin" on public.profiles
  using (id = (select auth.uid()) or (select private.is_admin()));
alter policy "profiles: modification de soi" on public.profiles
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
alter policy "codes promo: admin" on public.promo_codes using ((select private.is_admin()));
alter policy "push: suppression de ses abonnements" on public.push_subscriptions using (user_id = (select auth.uid()));
alter policy "push: ajout de ses abonnements" on public.push_subscriptions with check (user_id = (select auth.uid()));
alter policy "push: lecture de ses abonnements" on public.push_subscriptions using (user_id = (select auth.uid()));
alter policy "signalements: lecture auteur ou admin" on public.reports
  using (reporter_id = (select auth.uid()) or (select private.is_admin()));
alter policy "shops: lecture publique des actives" on public.shops
  using (is_active or owner_id = (select auth.uid()) or (select private.is_admin()));
alter policy "shops: modification par le propriétaire" on public.shops
  using (owner_id = (select auth.uid()) and is_active) with check (owner_id = (select auth.uid()) and is_active);

-- Produits : l'admin rejoint chaque règle, au lieu d'une deuxième règle à lire à chaque fois
drop policy "products: admin" on public.products;
alter policy "products: lecture publique" on public.products using (
  (is_available and exists (select 1 from public.shops s where s.id = shop_id and s.is_active))
  or private.owns_shop(shop_id)
  or (select private.is_admin())
);
alter policy "products: ajout par la boutique" on public.products with check (
  exists (select 1 from public.shops s where s.id = shop_id and s.owner_id = (select auth.uid()) and s.is_active)
  or (select private.is_admin())
);
alter policy "products: modification par la boutique" on public.products
  using (private.owns_shop(shop_id) or (select private.is_admin()))
  with check (
    exists (select 1 from public.shops s where s.id = shop_id and s.owner_id = (select auth.uid()) and s.is_active)
    or (select private.is_admin())
  );
alter policy "products: suppression par la boutique" on public.products
  using (private.owns_shop(shop_id) or (select private.is_admin()));

-- ---------------------------------------------------------------------------
-- 2. Index des liens entre tables (jointures, suppressions de compte).
-- ---------------------------------------------------------------------------
create index admin_log_admin_id_idx on public.admin_log (admin_id);
create index client_confirmations_confirmed_by_idx on public.client_confirmations (confirmed_by);
create index driver_profiles_verified_by_idx on public.driver_profiles (verified_by);
create index order_items_product_id_idx on public.order_items (product_id);
create index order_messages_sender_id_idx on public.order_messages (sender_id);
create index order_timeout_events_order_id_idx on public.order_timeout_events (order_id);
create index order_tracking_driver_id_idx on public.order_tracking (driver_id);
create index orders_shop_paid_by_idx on public.orders (shop_paid_by);
create index points_entries_created_by_idx on public.points_entries (created_by);
create index promo_codes_created_by_idx on public.promo_codes (created_by);
create index ratings_rater_id_idx on public.ratings (rater_id);
create index recharge_requests_reviewed_by_idx on public.recharge_requests (reviewed_by);
create index reports_order_id_idx on public.reports (order_id);

-- ---------------------------------------------------------------------------
-- 3. Recherche : « cafe » trouve « Café », avec un index même sur de gros catalogues.
-- ---------------------------------------------------------------------------
create extension if not exists pg_trgm with schema extensions;

-- Le dictionnaire est nommé : le résultat ne dépend pas de la session, il peut être stocké.
create function private.search_text(p_text text) returns text
language sql immutable parallel safe set search_path = '' as $$
  select lower(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(p_text, '')));
$$;
revoke all on function private.search_text(text) from public, anon;
grant execute on function private.search_text(text) to authenticated, service_role;

alter table public.products add column search_name text generated always as (private.search_text(name)) stored;
alter table public.shops add column search_name text generated always as (private.search_text(name)) stored;
create index products_search_name_idx on public.products using gin (search_name extensions.gin_trgm_ops);
