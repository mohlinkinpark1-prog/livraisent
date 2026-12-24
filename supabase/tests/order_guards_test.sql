-- Tests pgTAP : contrôles de la revue de sécurité (0064) et recherche (0065).
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(25);

create function pg_temp.login(p_id uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;
create function pg_temp.errand() returns uuid language sql as $$
  select (create_errand('Marché', 36.47, 2.83, 'Cité', 36.48, 2.84, 'Un sac', 200)).id;
$$;

insert into auth.users (id, email, is_anonymous) values
  ('00000000-0000-0000-0000-000000006401', 'livreur@test.dz', false),
  ('00000000-0000-0000-0000-000000006402', 'client@test.dz', false),
  ('00000000-0000-0000-0000-000000006403', null, true),
  ('00000000-0000-0000-0000-000000006404', 'admin@test.dz', false),
  ('00000000-0000-0000-0000-000000006405', 'double@test.dz', false),
  ('00000000-0000-0000-0000-000000006406', 'boutique@test.dz', false);
update profiles set role = 'livreur', phone = '0550006401' where id = '00000000-0000-0000-0000-000000006401';
update profiles set phone = '0550006402' where id = '00000000-0000-0000-0000-000000006402';
update profiles set role = 'admin' where id = '00000000-0000-0000-0000-000000006404';
update profiles set phone = '0550006401' where id = '00000000-0000-0000-0000-000000006405';
update profiles set role = 'boutique' where id = '00000000-0000-0000-0000-000000006406';
insert into driver_profiles (id, vehicle_type, verification_status, is_online)
  values ('00000000-0000-0000-0000-000000006401', 'moto', 'approved', true);
insert into shops (id, owner_id, name, address, lat, lng) values
  ('00000000-0000-0000-0000-0000000064a1', '00000000-0000-0000-0000-000000006406', 'Épicerie', 'Blida', 36.47, 2.83);
insert into products (shop_id, name, price_dzd) values ('00000000-0000-0000-0000-0000000064a1', 'Café Moulu', 300);
create temp table ids (k text primary key, id uuid) on commit drop;
grant all on ids to authenticated;

-- Un livreur ne livre pas sa propre commande
select pg_temp.login('00000000-0000-0000-0000-000000006401');
insert into ids values ('own', pg_temp.errand());
select throws_ok($$ select driver_accept_order((select id from ids where k = 'own')) $$, 'P0001',
  'Vous ne pouvez pas livrer votre propre commande', 'Accepter sa propre course : refus');
select throws_ok($$ select driver_counter_offer((select id from ids where k = 'own'), 250) $$, 'P0001',
  'Vous ne pouvez pas livrer votre propre commande', 'Contre-offre sur sa propre course : refus');
select pg_temp.login('00000000-0000-0000-0000-000000006405');
insert into ids values ('twin', pg_temp.errand());
select pg_temp.login('00000000-0000-0000-0000-000000006401');
select throws_ok($$ select driver_accept_order((select id from ids where k = 'twin')) $$, 'P0001',
  'Vous ne pouvez pas livrer votre propre commande', 'Ni celle de son deuxième compte au même numéro');

-- Une course à la fois, sauf sur le même trajet (shared_route_test)
select pg_temp.login('00000000-0000-0000-0000-000000006402');
insert into ids values ('c1', pg_temp.errand()),
  ('c2', (create_errand('Gare', 36.47, 2.83, 'Autre côté', 36.40, 2.75, 'Un sac', 200)).id); -- à l'opposé : une deuxième sur le trajet est permise (0058)
select pg_temp.login('00000000-0000-0000-0000-000000006401');
select lives_ok($$ select driver_accept_order((select id from ids where k = 'c1')) $$, 'La course d''un autre client : oui');
reset role;
select throws_ok($$ update orders set driver_id = '00000000-0000-0000-0000-000000006401', status = 'assigned' where id = (select id from ids where k = 'c2') $$,
  'P0001', 'Terminez d''abord votre course en cours', 'Deuxième course refusée par la commande elle-même');

-- Position du livreur : pendant la course seulement
select pg_temp.login('00000000-0000-0000-0000-000000006401');
insert into order_tracking (order_id, driver_id, lat, lng) select id, '00000000-0000-0000-0000-000000006401', 36.47, 2.83 from ids where k = 'c1';
select pg_temp.login('00000000-0000-0000-0000-000000006402');
select is((select count(*)::int from order_tracking), 1, 'Le client suit son livreur');
reset role;
update orders set status = 'picked_up' where id = (select id from ids where k = 'c1');
update orders set status = 'delivered', delivered_at = now() where id = (select id from ids where k = 'c1');
select pg_temp.login('00000000-0000-0000-0000-000000006402');
select is((select count(*)::int from order_tracking), 0, 'Plus après la livraison');
select pg_temp.login('00000000-0000-0000-0000-000000006401');
select is((select count(*)::int from order_tracking), 1, 'Le livreur voit toujours la sienne');

-- Code promo
select pg_temp.login('00000000-0000-0000-0000-000000006404');
select lives_ok($$ select admin_create_promo('SANSNUM', 100, 50) $$, 'Code créé');
select pg_temp.login('00000000-0000-0000-0000-000000006403');
select throws_ok($$ select check_promo_code('SANSNUM') $$, 'P0001',
  'Ajoutez votre numéro de téléphone à votre compte pour utiliser un code promo', 'Sans numéro : refus');
reset role;
update profiles set phone = '0550006403' where id = '00000000-0000-0000-0000-000000006403';
select pg_temp.login('00000000-0000-0000-0000-000000006403');
select lives_ok($$ select check_promo_code('SANSNUM') $$, 'Avec un numéro : accepté');

-- Trop de commandes ouvertes
select pg_temp.login('00000000-0000-0000-0000-000000006403');
select lives_ok($$ select pg_temp.errand() from generate_series(1, 10) $$, 'Dix commandes en cours');
select throws_ok($$ select pg_temp.errand() $$, 'P0001',
  'Vous avez trop de commandes en cours : attendez qu''une se termine', 'La onzième attend');
reset role;
update orders set status = 'cancelled' where id = (select id from orders where customer_id = '00000000-0000-0000-0000-000000006403' limit 1);
select pg_temp.login('00000000-0000-0000-0000-000000006403');
select lives_ok($$ select pg_temp.errand() $$, 'Une place se libère');

-- Notifications
select pg_temp.login('00000000-0000-0000-0000-000000006401');
select lives_ok($$ select register_push_device('https://fcm.googleapis.com/fcm/send/abc', '{"p256dh":"a","auth":"b"}') $$, 'Appareil enregistré');
select pg_temp.login('00000000-0000-0000-0000-000000006402');
select lives_ok($$ select register_push_device('https://fcm.googleapis.com/fcm/send/abc', '{"p256dh":"a","auth":"b"}') $$, 'Même appareil, autre compte');
select is((select count(*)::int from push_subscriptions), 1, 'L''appareil suit le compte connecté');
select pg_temp.login('00000000-0000-0000-0000-000000006401');
select is((select count(*)::int from push_subscriptions), 0, 'Et quitte l''ancien');
select throws_ok($$ select register_push_device('https://exemple.com/interne', '{}') $$, '23514', null, 'Adresse inconnue refusée');
select throws_ok($$ insert into push_subscriptions (user_id, endpoint, keys) values ('00000000-0000-0000-0000-000000006401', 'https://exemple.com/?https://fcm.googleapis.com/', '{}') $$,
  '23514', null, 'Même sans passer par la fonction');
select lives_ok($$ select register_push_device('https://web.push.apple.com/abc', '{}') $$, 'iPhone accepté');
select lives_ok($$ select register_push_device('https://updates.push.services.mozilla.com/wpush/v2/abc', '{}') $$, 'Firefox accepté');

-- Recherche et droits (0065)
reset role;
set local role anon;
select is((select count(*)::int from products where search_name ilike '%cafe%'), 1, '« cafe » trouve « Café »');
reset role;
select is((select count(*)::int from information_schema.role_table_grants
  where table_schema = 'public' and grantee in ('anon', 'authenticated') and privilege_type in ('TRUNCATE', 'TRIGGER', 'REFERENCES')),
  0, 'Aucun droit de vider une table');
-- L'admin garde la main sur les produits
select pg_temp.login('00000000-0000-0000-0000-000000006404');
update products set price_dzd = 310 where shop_id = '00000000-0000-0000-0000-0000000064a1';
select is((select price_dzd from products where shop_id = '00000000-0000-0000-0000-0000000064a1'), 310, 'L''admin modifie un produit');

select * from finish();
rollback;
