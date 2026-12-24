-- Tests pgTAP : un livreur accepte une course prête (un seul gagnant).
-- La course simultanée de deux livreurs est garantie par l'UPDATE
-- conditionnel (verrou de ligne) ; ici on vérifie qu'un second essai échoue.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(9);

create function pg_temp.login(p_id uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000501', 'client@test.dz'),
  ('00000000-0000-0000-0000-000000000502', 'boutique@test.dz'),
  ('00000000-0000-0000-0000-000000000503', 'livreur1@test.dz'),
  ('00000000-0000-0000-0000-000000000504', 'livreur2@test.dz'),
  ('00000000-0000-0000-0000-000000000505', 'livreur-hors-ligne@test.dz');
update profiles set role = 'boutique' where id = '00000000-0000-0000-0000-000000000502';
update profiles set role = 'livreur' where id in (
  '00000000-0000-0000-0000-000000000503', '00000000-0000-0000-0000-000000000504', '00000000-0000-0000-0000-000000000505');
insert into driver_profiles (id, vehicle_type, is_online) values
  ('00000000-0000-0000-0000-000000000503', 'moto', true),
  ('00000000-0000-0000-0000-000000000504', 'vélo', true),
  ('00000000-0000-0000-0000-000000000505', 'vélo', false);
-- Comptes livreurs déjà vérifiés (voir driver_verification_test.sql)
update driver_profiles set verification_status = 'approved';
insert into shops (id, owner_id, name, address, lat, lng, is_open) values
  ('00000000-0000-0000-0000-0000000005a1', '00000000-0000-0000-0000-000000000502', 'A', 'Alger', 36.75, 3.05, true);
insert into orders (id, customer_id, shop_id, status, subtotal_dzd, delivery_fee_dzd, total_dzd,
                    shop_amount_dzd, driver_amount_dzd, platform_amount_dzd, delivery_address, delivery_lat, delivery_lng)
select id::uuid, '00000000-0000-0000-0000-000000000501', '00000000-0000-0000-0000-0000000005a1', st::order_status,
       1000, 200, 1200, 1000, 200, 0, 'Bab Ezzouar', 36.72, 3.18
from (values ('00000000-0000-0000-0000-0000000005c1', 'ready'),
             ('00000000-0000-0000-0000-0000000005c2', 'ready'),
             ('00000000-0000-0000-0000-0000000005c3', 'accepted')) v(id, st);
-- La deuxième part à l'opposé (deux courses sur le même trajet : shared_route_test.sql)
update orders set delivery_lng = 2.90 where id = '00000000-0000-0000-0000-0000000005c2';

select pg_temp.login('00000000-0000-0000-0000-000000000501');
select throws_ok($$ select driver_accept_order('00000000-0000-0000-0000-0000000005c1') $$,
  'P0001', 'Réservé aux livreurs', 'Un client ne peut pas accepter de course');

select pg_temp.login('00000000-0000-0000-0000-000000000505');
select throws_ok($$ select driver_accept_order('00000000-0000-0000-0000-0000000005c1') $$,
  'P0001', 'Passez en ligne pour accepter une course', 'Un livreur hors ligne ne peut pas accepter');

select pg_temp.login('00000000-0000-0000-0000-000000000503');
select is((select count(*)::int from orders where shop_id = '00000000-0000-0000-0000-0000000005a1'), 2,
  'Le livreur voit les courses prêtes, pas celles en préparation');
select throws_ok($$ select driver_accept_order('00000000-0000-0000-0000-0000000005c3') $$,
  'P0001', 'Course déjà prise', 'Une commande pas encore prête ne peut pas être prise');
select results_eq(
  $$ select status::text, driver_id from driver_accept_order('00000000-0000-0000-0000-0000000005c1') $$,
  $$ values ('assigned', '00000000-0000-0000-0000-000000000503'::uuid) $$,
  'Le livreur prend la course'
);
select throws_ok($$ select driver_accept_order('00000000-0000-0000-0000-0000000005c2') $$,
  'P0001', 'Terminez d''abord votre course en cours', 'Pas de deuxième course hors du trajet');

select pg_temp.login('00000000-0000-0000-0000-000000000504');
select throws_ok($$ select driver_accept_order('00000000-0000-0000-0000-0000000005c1') $$,
  'P0001', 'Course déjà prise', 'Un second livreur ne peut plus la prendre');
select is((select count(*)::int from orders where id = '00000000-0000-0000-0000-0000000005c1'), 0,
  'La course prise disparaît pour les autres livreurs');
reset role;
select is((select driver_id from orders where id = '00000000-0000-0000-0000-0000000005c1'),
  '00000000-0000-0000-0000-000000000503'::uuid, 'Exactement un gagnant');

select * from finish();
rollback;
