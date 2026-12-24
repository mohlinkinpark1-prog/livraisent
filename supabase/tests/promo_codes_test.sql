-- Tests pgTAP : codes promo (0037).
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(30);

create function pg_temp.login(p_id uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;
-- Une course d'un colis à 200 DA avec ce code
create function pg_temp.errand(p_code text, p_fee integer default 200, p_budget integer default null) returns public.orders language sql as $$
  select create_errand_with_promo(p_code, 'Marché', 36.47, 2.83, 'Cité', 36.48, 2.84, 'Un sac', p_fee, p_purchase_budget_dzd => p_budget);
$$;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000e01', 'client@test.dz'),
  ('00000000-0000-0000-0000-000000000e02', 'boutique@test.dz'),
  ('00000000-0000-0000-0000-000000000e03', 'livreur@test.dz'),
  ('00000000-0000-0000-0000-000000000e04', 'admin@test.dz'),
  ('00000000-0000-0000-0000-000000000e05', 'client2@test.dz'),
  ('00000000-0000-0000-0000-000000000e06', 'client3@test.dz');
update profiles set phone = '0550000001' where id in ('00000000-0000-0000-0000-000000000e01', '00000000-0000-0000-0000-000000000e05');
update profiles set phone = '0550000003' where id = '00000000-0000-0000-0000-000000000e06';
update profiles set role = 'boutique' where id = '00000000-0000-0000-0000-000000000e02';
update profiles set role = 'livreur' where id = '00000000-0000-0000-0000-000000000e03';
update profiles set role = 'admin' where id = '00000000-0000-0000-0000-000000000e04';
insert into driver_profiles (id, vehicle_type, verification_status, is_online) values ('00000000-0000-0000-0000-000000000e03', 'moto', 'approved', true);
insert into shops (id, owner_id, name, address, lat, lng, is_open) values
  ('00000000-0000-0000-0000-000000000ea1', '00000000-0000-0000-0000-000000000e02', 'A', 'Blida', 36.47, 2.83, true);
insert into products (id, shop_id, name, price_dzd) values
  ('00000000-0000-0000-0000-000000000eb1', '00000000-0000-0000-0000-000000000ea1', 'Pain', 500);

-- Admin
select pg_temp.login('00000000-0000-0000-0000-000000000e01');
select throws_ok($$ select admin_create_promo('PIRATE', 5000, 10) $$, 'P0001', 'Réservé aux administrateurs', 'Un client ne crée pas de code');
select pg_temp.login('00000000-0000-0000-0000-000000000e04');
select lives_ok($$ select admin_create_promo(' bien venue ', 100, 2, true) $$, 'Code créé');
select lives_ok($$ select admin_create_promo('GRATUIT', 500, 100) $$, 'Code plus grand que la livraison');
select throws_ok($$ select admin_create_promo('BIENVENUE', 50, 10) $$, 'P0001', 'Ce code existe déjà', 'Pas de doublon');
select throws_ok($$ select admin_create_promo('ÉTÉ', 50, 10) $$, 'P0001', 'Le code doit faire 3 à 20 lettres ou chiffres, sans accent', 'Sans accent');
select throws_ok($$ select admin_create_promo('PETIT', 15, 10) $$, 'P0001', 'Réduction entre 10 et 5000 DA, par tranche de 10 DA', 'Par tranche de 10 DA');
select throws_ok($$ select admin_create_promo('VIEUX', 50, 10, false, now() - interval '1 day') $$, 'P0001', 'La date de fin est déjà passée', 'Date passée');

-- Client : commande en boutique
select pg_temp.login('00000000-0000-0000-0000-000000000e01');
select is((select count(*)::int from promo_codes), 0, 'Un client ne voit pas la liste des codes');
select is(check_promo_code('bienvenue'), 100, 'Le code tapé en minuscules marche');
select throws_ok($$ select check_promo_code('RIEN') $$, 'P0001', 'Code promo inconnu', 'Code inconnu');
create temp table o on commit drop as
  select * from create_order_with_promo('BIENVENUE', '00000000-0000-0000-0000-000000000ea1',
    '[{"product_id": "00000000-0000-0000-0000-000000000eb1", "quantity": 2}]', 'Cité', 36.48, 2.84, null, 250);
select results_eq($$ select subtotal_dzd, delivery_fee_dzd, delivery_discount_dzd, total_dzd, shop_amount_dzd, driver_amount_dzd from o $$,
  $$ values (1000, 250, 100, 1150, 1000, 150) $$, 'La réduction baisse la livraison, pas la boutique');
select throws_ok($$ select pg_temp.errand('BIENVENUE') $$, 'P0001', 'Vous avez déjà utilisé ce code promo', 'Une fois par personne');
select is((select count(*)::int from orders where customer_id = '00000000-0000-0000-0000-000000000e01'), 1, 'Code refusé : pas de commande créée');
select pg_temp.login('00000000-0000-0000-0000-000000000e05');
select throws_ok($$ select check_promo_code('BIENVENUE') $$, 'P0001', 'Vous avez déjà utilisé ce code promo', 'Même téléphone, autre compte : refusé');

-- Première commande seulement
select pg_temp.login('00000000-0000-0000-0000-000000000e06');
select lives_ok($$ select create_errand('Marché', 36.47, 2.83, 'Cité', 36.48, 2.84, 'Un sac', 200) $$, 'Commande sans code');
select throws_ok($$ select pg_temp.errand('BIENVENUE') $$, 'P0001', 'Ce code promo est réservé à la première commande', 'Pas la première commande');

-- La réduction ne dépasse pas la livraison ; elle suit une contre-offre
create temp table e on commit drop as select * from pg_temp.errand('GRATUIT');
grant select on e, o to authenticated;
select results_eq($$ select delivery_discount_dzd, total_dzd, driver_amount_dzd from e $$, $$ values (200, 0, 0) $$, 'Livraison offerte, jamais négative');
reset role;
update promo_codes set discount_dzd = 100 where code = 'GRATUIT';
update orders set status = 'cancelled' where id = (select id from e);
select pg_temp.login('00000000-0000-0000-0000-000000000e06');
create temp table e2 on commit drop as select * from pg_temp.errand('GRATUIT');
grant select on e2 to authenticated;
select is((select total_dzd from e2), 100, 'Commande annulée : le code redevient utilisable');
select pg_temp.login('00000000-0000-0000-0000-000000000e03');
select lives_ok($$ select driver_counter_offer((select id from e2), 300) $$, 'Contre-offre du livreur');
select pg_temp.login('00000000-0000-0000-0000-000000000e06');
select results_eq($$ select total_dzd, driver_amount_dzd, delivery_discount_dzd
  from customer_accept_counter_offer((select id from fee_counter_offers where order_id = (select id from e2))) $$,
  $$ values (200, 200, 100) $$, 'Contre-offre acceptée : la réduction reste');

-- Livraison : la différence arrive en points, une fois
reset role;
update orders set status = 'picked_up' where id = (select id from e2);
update delivery_codes set code = '1234' where order_id = (select id from e2);
select pg_temp.login('00000000-0000-0000-0000-000000000e03');
select is((confirm_delivery((select id from e2), '1234', 200) ->> 'ok')::boolean, true, 'Livrée');
select results_eq($$ select kind, points from points_entries where order_id = (select id from e2) order by kind $$,
  $$ values ('order', 0), ('promo', 10) $$, 'Réduction de 100 DA = 10 points');
select is((select balance from points_accounts where user_id = '00000000-0000-0000-0000-000000000e03'), 10, 'Solde du livreur');

-- Achats avancés : la réduction ne touche pas au remboursement
reset role;
update orders set delivery_discount_dzd = 0, promo_code_id = null where id = (select id from o);
insert into orders (id, customer_id, driver_id, kind, status, subtotal_dzd, delivery_fee_dzd, delivery_discount_dzd, total_dzd,
  shop_amount_dzd, driver_amount_dzd, platform_amount_dzd, pickup_address, pickup_lat, pickup_lng, delivery_address, delivery_lat, delivery_lng, item_description)
values ('00000000-0000-0000-0000-000000000ec1', '00000000-0000-0000-0000-000000000e06', '00000000-0000-0000-0000-000000000e03', 'errand', 'assigned',
  0, 200, 100, 100, 0, 100, 0, 'Marché', 36.47, 2.83, 'Cité', 36.48, 2.84, 'Pain');
update orders set purchase_budget_dzd = 1000, purchase_amount_dzd = 800, receipt_path = 'x', subtotal_dzd = 800, total_dzd = 1000, driver_amount_dzd = 1000
where id = '00000000-0000-0000-0000-000000000ec1';
select results_eq($$ select total_dzd, driver_amount_dzd from orders where id = '00000000-0000-0000-0000-000000000ec1' $$,
  $$ values (900, 900) $$, 'Achats 800 + livraison 200 − réduction 100');

-- Épuisé, expiré, arrêté
update promo_codes set max_uses = 1, first_order_only = false where code = 'GRATUIT';
select pg_temp.login('00000000-0000-0000-0000-000000000e01');
select throws_ok($$ select check_promo_code('GRATUIT') $$, 'P0001', 'Ce code promo est épuisé', 'Épuisé');
reset role;
update promo_codes set max_uses = 100, expires_at = now() where code = 'GRATUIT';
select pg_temp.login('00000000-0000-0000-0000-000000000e01');
select throws_ok($$ select check_promo_code('GRATUIT') $$, 'P0001', 'Ce code promo est expiré', 'Expiré');
select throws_ok($$ select * from admin_list_promos() $$, 'P0001', 'Réservé aux administrateurs', 'Liste réservée à l''admin');
select pg_temp.login('00000000-0000-0000-0000-000000000e04');
select results_eq($$ select code, uses::int, given_dzd::int from admin_list_promos() where code = 'GRATUIT' $$,
  $$ values ('GRATUIT', 1, 100) $$, 'L''admin suit les utilisations');
select lives_ok($$ select admin_set_promo_active((select id from promo_codes where code = 'BIENVENUE'), false) $$, 'Code arrêté');
select pg_temp.login('00000000-0000-0000-0000-000000000e01');
select throws_ok($$ select check_promo_code('BIENVENUE') $$, 'P0001', 'Code promo inconnu', 'Un code arrêté ne marche plus');

select * from finish();
rollback;
