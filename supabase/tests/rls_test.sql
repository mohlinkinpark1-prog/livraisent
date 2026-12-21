-- Tests pgTAP des règles d'accès (RLS).
-- Lancement : `supabase test db` (projet Supabase local ou lié)
-- ou sans Docker : `tests/db/local/run.sh` (Postgres nu + imitation Supabase).
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(22);

-- ---------------------------------------------------------------------------
-- Données (insérées en propriétaire de la base : la RLS ne s'applique pas)
-- ---------------------------------------------------------------------------
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'alice@test.dz'),
  ('00000000-0000-0000-0000-0000000000b0', 'bob@test.dz'),
  ('00000000-0000-0000-0000-0000000000c1', 'boutique1@test.dz'),
  ('00000000-0000-0000-0000-0000000000c2', 'boutique2@test.dz'),
  ('00000000-0000-0000-0000-0000000000d1', 'livreur1@test.dz'),
  ('00000000-0000-0000-0000-0000000000d2', 'livreur-inactif@test.dz'),
  ('00000000-0000-0000-0000-0000000000ad', 'admin@test.dz');

insert into profiles (id, role, full_name) values
  ('00000000-0000-0000-0000-0000000000a1', 'client', 'Alice'),
  ('00000000-0000-0000-0000-0000000000b0', 'client', 'Bob'),
  ('00000000-0000-0000-0000-0000000000c1', 'boutique', 'Boutique 1'),
  ('00000000-0000-0000-0000-0000000000c2', 'boutique', 'Boutique 2'),
  ('00000000-0000-0000-0000-0000000000d1', 'livreur', 'Livreur 1'),
  ('00000000-0000-0000-0000-0000000000d2', 'livreur', 'Livreur inactif'),
  ('00000000-0000-0000-0000-0000000000ad', 'admin', 'Admin')
-- le trigger handle_new_user (migration 0004) a déjà créé des profils client
on conflict (id) do update set role = excluded.role, full_name = excluded.full_name;

insert into driver_profiles (id, vehicle_type, is_active) values
  ('00000000-0000-0000-0000-0000000000d1', 'moto', true),
  ('00000000-0000-0000-0000-0000000000d2', 'moto', false);
-- Comptes livreurs déjà vérifiés (voir driver_verification_test.sql)
update driver_profiles set verification_status = 'approved';

insert into shops (id, owner_id, name, address, lat, lng, is_open) values
  ('00000000-0000-0000-0000-00000000005a', '00000000-0000-0000-0000-0000000000c1',
   'Épicerie Didouche', '12 rue Didouche Mourad, Alger', 36.7538, 3.0588, true),
  ('00000000-0000-0000-0000-00000000005b', '00000000-0000-0000-0000-0000000000c2',
   'Boulangerie Bab El Oued', 'Bab El Oued, Alger', 36.7900, 3.0500, true);

insert into products (id, shop_id, name, price_dzd) values
  ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-00000000005a', 'Lait 1 L', 120);

-- Commande d'Alice, en attente
insert into orders (id, customer_id, shop_id, status, subtotal_dzd, delivery_fee_dzd, total_dzd,
                    shop_amount_dzd, driver_amount_dzd, platform_amount_dzd,
                    delivery_address, delivery_lat, delivery_lng) values
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1',
   '00000000-0000-0000-0000-00000000005a', 'pending', 1000, 200, 1200, 1000, 200, 0,
   'Cité 5 Juillet, Bab Ezzouar', 36.7213, 3.1828),
-- Commande d'Alice, prête, sans livreur (course ouverte)
  ('00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000a1',
   '00000000-0000-0000-0000-00000000005a', 'ready', 1000, 200, 1200, 1000, 200, 0,
   'Cité 5 Juillet, Bab Ezzouar', 36.7213, 3.1828);

insert into order_items (order_id, product_id, product_name, unit_price_dzd, quantity) values
  ('00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000e1', 'Lait 1 L', 120, 2);

insert into delivery_codes (order_id, code) values
  ('00000000-0000-0000-0000-0000000000f1', '4821'),
  ('00000000-0000-0000-0000-0000000000f2', '1937');

-- Se connecter en tant qu'utilisateur (comme le fait l'API Supabase)
create function pg_temp.login(p_id uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- 1. RLS activée sur toutes les tables du schéma public
-- ---------------------------------------------------------------------------
select is(
  (select count(*)::int from pg_tables where schemaname = 'public' and not rowsecurity),
  0, 'RLS activée sur toutes les tables'
);

-- ---------------------------------------------------------------------------
-- 2. Commandes entre clients
-- ---------------------------------------------------------------------------
select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
select is((select count(*)::int from orders), 2, 'Alice voit ses 2 commandes');
select is((select count(*)::int from delivery_codes), 2, 'Alice voit ses codes de livraison');

reset role;
select pg_temp.login('00000000-0000-0000-0000-0000000000b0');
select is((select count(*)::int from orders), 0, 'Bob ne voit pas les commandes d''Alice, même prêtes');
select is((select count(*)::int from order_items), 0, 'Bob ne voit pas les articles d''Alice');
select is((select count(*)::int from delivery_codes), 0, 'Bob ne voit pas les codes d''Alice');
select throws_ok(
  $$ insert into orders (customer_id, shop_id, subtotal_dzd, delivery_fee_dzd, total_dzd,
       shop_amount_dzd, driver_amount_dzd, platform_amount_dzd, delivery_address, delivery_lat, delivery_lng)
     values ('00000000-0000-0000-0000-0000000000b0', '00000000-0000-0000-0000-00000000005a',
       0, 0, 0, 0, 0, 0, 'x', 36.7, 3.0) $$,
  '42501', null, 'Un client ne peut pas créer une commande directement (create_order obligatoire)'
);

-- ---------------------------------------------------------------------------
-- 3. Boutiques
-- ---------------------------------------------------------------------------
reset role;
select pg_temp.login('00000000-0000-0000-0000-0000000000c1');
select is((select count(*)::int from orders), 2, 'La boutique 1 voit les commandes de sa boutique');
select is((select count(*)::int from delivery_codes), 0, 'La boutique ne voit pas les codes de livraison');

reset role;
select pg_temp.login('00000000-0000-0000-0000-0000000000c2');
select is((select count(*)::int from orders), 0, 'La boutique 2 ne voit pas les commandes d''une autre boutique');
select throws_ok(
  $$ insert into products (shop_id, name, price_dzd)
     values ('00000000-0000-0000-0000-00000000005a', 'Intrus', 10) $$,
  '42501', null, 'La boutique 2 ne peut pas ajouter un produit chez la boutique 1'
);
update products set price_dzd = 1 where id = '00000000-0000-0000-0000-0000000000e1';
reset role;
select is((select price_dzd from products where id = '00000000-0000-0000-0000-0000000000e1'), 120,
  'La boutique 2 ne peut pas modifier le prix d''un produit de la boutique 1');

-- ---------------------------------------------------------------------------
-- 4. Livreurs : courses prêtes visibles seulement par un livreur actif
-- ---------------------------------------------------------------------------
select pg_temp.login('00000000-0000-0000-0000-0000000000d1');
select results_eq(
  $$ select id from orders $$,
  $$ values ('00000000-0000-0000-0000-0000000000f2'::uuid) $$,
  'Le livreur actif voit la course prête, pas la commande en attente'
);
select is((select count(*)::int from order_items), 1, 'Le livreur actif voit les articles de la course prête');
select is((select count(*)::int from delivery_codes), 0, 'Le livreur ne lit jamais les codes de livraison');
select throws_ok(
  $$ update orders set driver_id = auth.uid(), status = 'assigned'
     where id = '00000000-0000-0000-0000-0000000000f2' $$,
  '42501', null, 'Le livreur ne peut pas se donner une course sans passer par la RPC'
);

reset role;
select pg_temp.login('00000000-0000-0000-0000-0000000000d2');
select is((select count(*)::int from orders), 0, 'Un livreur désactivé ne voit aucune course');

-- ---------------------------------------------------------------------------
-- 5. Profils : le rôle ne se modifie pas soi-même
-- ---------------------------------------------------------------------------
reset role;
select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
select throws_ok(
  $$ update profiles set role = 'admin' where id = auth.uid() $$,
  '42501', null, 'Un client ne peut pas se donner le rôle admin'
);
select lives_ok(
  $$ update profiles set full_name = 'Alice B.', phone = '0555123456' where id = auth.uid() $$,
  'Un client peut modifier son nom et son téléphone'
);
select is((select count(*)::int from profiles), 1, 'Un client ne voit que son propre profil');

-- ---------------------------------------------------------------------------
-- 6. Admin et réglages
-- ---------------------------------------------------------------------------
reset role;
select pg_temp.login('00000000-0000-0000-0000-0000000000ad');
select is((select count(*)::int from orders), 2, 'L''admin voit toutes les commandes');

reset role;
set local role anon;
select is((select value from platform_settings where key = 'delivery_fee_dzd'), '200',
  'Les frais de livraison (200 DA) sont lisibles publiquement');

reset role;
select * from finish();
rollback;
