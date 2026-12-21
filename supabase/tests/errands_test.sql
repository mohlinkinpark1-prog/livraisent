-- Tests pgTAP : livraisons libres (sans boutique).
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(15);

create function pg_temp.login(p_id uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000901', 'client@test.dz'),
  ('00000000-0000-0000-0000-000000000902', 'livreur@test.dz'),
  ('00000000-0000-0000-0000-000000000903', 'autre@test.dz'),
  ('00000000-0000-0000-0000-000000000904', 'boutique@test.dz');
update profiles set role = 'livreur' where id = '00000000-0000-0000-0000-000000000902';
update profiles set role = 'boutique' where id = '00000000-0000-0000-0000-000000000904';
insert into driver_profiles (id, vehicle_type, is_online) values ('00000000-0000-0000-0000-000000000902', 'moto', true);
-- Comptes livreurs déjà vérifiés (voir driver_verification_test.sql)
update driver_profiles set verification_status = 'approved';
insert into shops (id, owner_id, name, address, lat, lng, is_open) values
  ('00000000-0000-0000-0000-0000000009a1', '00000000-0000-0000-0000-000000000904', 'A', 'Ghazaouet', 35.09, -1.84, true);

create function pg_temp.errand(p_fee integer, p_desc text default 'Un sac de vêtements') returns public.orders
language sql as $$
  select create_errand('Cité 200 logements, Ghazaouet', 35.09, -1.86, 'Sidi Amar', 35.08, -1.80, p_desc, p_fee, '0555123456', null, 'Sonner au 2e');
$$;

select pg_temp.login('00000000-0000-0000-0000-000000000901');
select results_eq(
  $$ select kind, status::text, shop_id is null, subtotal_dzd, delivery_fee_dzd, total_dzd, driver_amount_dzd, shop_amount_dzd
     from pg_temp.errand(300) $$,
  $$ values ('errand', 'ready', true, 0, 300, 300, 300, 0) $$,
  'Une livraison libre est créée prête, sans boutique, au prix proposé'
);
select is((select count(*)::int from delivery_codes d join orders o on o.id = d.order_id where o.kind = 'errand'), 1,
  'Le client a un code de livraison');
select throws_ok($$ select pg_temp.errand(20) $$, 'P0001', 'Prix de livraison entre 100 et 3000 DA', 'Prix hors fourchette refusé');
select throws_ok($$ select pg_temp.errand(300, '  ') $$, 'P0001', 'Décrivez ce qu''il faut livrer', 'Description obligatoire');
select throws_ok(
  $$ select create_errand('Paris', 48.85, 2.35, 'Sidi Amar', 35.08, -1.80, 'x', 300) $$,
  'P0001', 'Adresse de départ hors de la zone de livraison', 'Départ hors d''Algérie refusé');
select throws_ok(
  $$ select create_errand('A', 35.09, -1.86, 'B', 35.08, -1.80, 'x', 300, '12345') $$,
  'P0001', 'Téléphone au départ invalide (ex. 0555123456)', 'Téléphone invalide refusé');

-- Une autre personne et la boutique ne la voient pas
select pg_temp.login('00000000-0000-0000-0000-000000000903');
select is((select count(*)::int from orders where kind = 'errand'), 0, 'Un autre client ne voit pas la livraison');
select pg_temp.login('00000000-0000-0000-0000-000000000904');
select is((select count(*)::int from orders where kind = 'errand'), 0, 'Une boutique ne voit pas la livraison');

-- Le livreur la voit et la prend, puis la livre avec le code
select pg_temp.login('00000000-0000-0000-0000-000000000902');
select is((select count(*)::int from orders where kind = 'errand' and status = 'ready'), 1, 'Le livreur actif voit la course');
select results_eq($$ select status::text from driver_accept_order((select id from orders where kind = 'errand')) $$,
  $$ values ('assigned') $$, 'Le livreur prend la course');
select results_eq($$ select status::text from mark_picked_up((select id from orders where kind = 'errand')) $$,
  $$ values ('picked_up') $$, 'Colis récupéré');
reset role;
create temp table t_code as select d.code, o.id from delivery_codes d join orders o on o.id = d.order_id where o.kind = 'errand';
grant select on t_code to authenticated;
select pg_temp.login('00000000-0000-0000-0000-000000000902');
select is(
  (select (confirm_delivery((select id from t_code), (select code from t_code), 300) ->> 'ok')::boolean),
  true, 'Livrée avec le code');

-- Annulation par le client
select pg_temp.login('00000000-0000-0000-0000-000000000901');
create temp table t_e2 as select id from pg_temp.errand(250);
select results_eq($$ select status::text, cancelled_by::text from customer_cancel_errand((select id from t_e2)) $$,
  $$ values ('cancelled', 'client') $$, 'Le client annule avant qu''un livreur la prenne');
select throws_ok($$ select customer_cancel_errand((select id from t_code)) $$, 'P0001',
  'Annulation impossible : un livreur a peut-être déjà pris la course', 'Impossible d''annuler une course livrée');

-- Contrainte : une commande boutique garde sa boutique
reset role;
select throws_ok(
  $$ insert into orders (customer_id, shop_id, kind, subtotal_dzd, delivery_fee_dzd, total_dzd, shop_amount_dzd, driver_amount_dzd,
       platform_amount_dzd, delivery_address, delivery_lat, delivery_lng)
     values ('00000000-0000-0000-0000-000000000901', null, 'shop', 100, 200, 300, 100, 200, 0, 'x', 35, -1.8) $$,
  '23514', null, 'Une commande boutique sans boutique est refusée');

select * from finish();
rollback;
