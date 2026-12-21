-- Tests pgTAP : prix de livraison proposé par le client, contre-offres des livreurs.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(17);

create function pg_temp.login(p_id uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000701', 'client@test.dz'),
  ('00000000-0000-0000-0000-000000000702', 'boutique@test.dz'),
  ('00000000-0000-0000-0000-000000000703', 'livreur1@test.dz'),
  ('00000000-0000-0000-0000-000000000704', 'livreur2@test.dz'),
  ('00000000-0000-0000-0000-000000000705', 'autre-client@test.dz');
update profiles set role = 'boutique' where id = '00000000-0000-0000-0000-000000000702';
update profiles set role = 'livreur' where id in ('00000000-0000-0000-0000-000000000703', '00000000-0000-0000-0000-000000000704');
insert into driver_profiles (id, vehicle_type, is_online) values
  ('00000000-0000-0000-0000-000000000703', 'moto', true),
  ('00000000-0000-0000-0000-000000000704', 'vélo', true);
-- Comptes livreurs déjà vérifiés (voir driver_verification_test.sql)
update driver_profiles set verification_status = 'approved';
insert into shops (id, owner_id, name, address, lat, lng, is_open) values
  ('00000000-0000-0000-0000-0000000007a1', '00000000-0000-0000-0000-000000000702', 'A', 'Ghazaouet', 35.09, -1.84, true);
insert into products (id, shop_id, name, price_dzd) values
  ('00000000-0000-0000-0000-0000000007b1', '00000000-0000-0000-0000-0000000007a1', 'Pain', 50);

-- 1. Le client propose un prix
select pg_temp.login('00000000-0000-0000-0000-000000000701');
select results_eq(
  $$ select delivery_fee_dzd, total_dzd, driver_amount_dzd from create_order(
       '00000000-0000-0000-0000-0000000007a1', '[{"product_id":"00000000-0000-0000-0000-0000000007b1","quantity":2}]',
       'Sidi Amar', 35.08, -1.80, null, 150) $$,
  $$ values (150, 250, 150) $$,
  'Le prix proposé par le client est enregistré'
);
select results_eq(
  $$ select delivery_fee_dzd from create_order(
       '00000000-0000-0000-0000-0000000007a1', '[{"product_id":"00000000-0000-0000-0000-0000000007b1","quantity":1}]',
       'Sidi Amar', 35.08, -1.80) $$,
  $$ values (200) $$,
  'Sans proposition : prix suggéré (200 DA)'
);
select throws_ok(
  $$ select create_order('00000000-0000-0000-0000-0000000007a1', '[{"product_id":"00000000-0000-0000-0000-0000000007b1","quantity":1}]',
       'Sidi Amar', 35.08, -1.80, null, 20) $$,
  'P0001', 'Prix de livraison entre 100 et 3000 DA', 'Prix trop bas refusé');
select throws_ok(
  $$ select create_order('00000000-0000-0000-0000-0000000007a1', '[{"product_id":"00000000-0000-0000-0000-0000000007b1","quantity":1}]',
       'Sidi Amar', 35.08, -1.80, null, 9000) $$,
  'P0001', 'Prix de livraison entre 100 et 3000 DA', 'Prix trop haut refusé');

-- La boutique prépare la première commande (prix 150)
reset role;
create temp table t_order as select id from orders where delivery_fee_dzd = 150;
grant select on t_order to authenticated;
update orders set status = 'ready' where id = (select id from t_order);

-- 2. Contre-offres
select pg_temp.login('00000000-0000-0000-0000-000000000701');
select throws_ok($$ select driver_counter_offer((select id from t_order), 300) $$,
  'P0001', 'Réservé aux livreurs', 'Un client ne fait pas de contre-offre');

select pg_temp.login('00000000-0000-0000-0000-000000000703');
select throws_ok($$ select driver_counter_offer((select id from t_order), 150) $$,
  'P0001', 'Même prix que le client : acceptez directement la course', 'Une contre-offre au même prix est inutile');
select throws_ok($$ select driver_counter_offer((select id from t_order), 50) $$,
  'P0001', 'Prix de livraison entre 100 et 3000 DA', 'Contre-offre hors fourchette refusée');
select lives_ok($$ select driver_counter_offer((select id from t_order), 250) $$, 'Livreur 1 propose 250 DA');
select lives_ok($$ select driver_counter_offer((select id from t_order), 300) $$, 'Livreur 1 change sa contre-offre');
select is((select count(*)::int from fee_counter_offers), 1, 'Une seule contre-offre par livreur (remplacée)');

select pg_temp.login('00000000-0000-0000-0000-000000000704');
select lives_ok($$ select driver_counter_offer((select id from t_order), 220) $$, 'Livreur 2 propose 220 DA');
select is((select count(*)::int from fee_counter_offers), 1, 'Un livreur ne voit pas la contre-offre d''un autre');

-- 3. Le client choisit
select pg_temp.login('00000000-0000-0000-0000-000000000705');
select throws_ok($$ select customer_accept_counter_offer((select id from fee_counter_offers limit 1)) $$,
  'P0001', 'Offre introuvable', 'Un autre client ne peut pas accepter');

select pg_temp.login('00000000-0000-0000-0000-000000000701');
select is((select count(*)::int from fee_counter_offers), 2, 'Le client voit les deux contre-offres');
select results_eq(
  $$ select status::text, driver_id, delivery_fee_dzd, total_dzd, driver_amount_dzd
     from customer_accept_counter_offer((select id from fee_counter_offers where fee_dzd = 220)) $$,
  $$ values ('assigned', '00000000-0000-0000-0000-000000000704'::uuid, 220, 320, 220) $$,
  'Le client accepte 220 DA : course attribuée au livreur 2, total recalculé'
);
select results_eq(
  $$ select fee_dzd, status from fee_counter_offers order by fee_dzd $$,
  $$ values (220, 'accepted'), (300, 'declined') $$,
  'L''offre choisie est acceptée, l''autre refusée'
);
select throws_ok($$ select customer_accept_counter_offer((select id from fee_counter_offers where fee_dzd = 300)) $$,
  'P0001', 'Cette offre n''est plus valable', 'Une offre refusée ne peut plus être acceptée');

select * from finish();
rollback;
