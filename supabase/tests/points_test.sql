-- Tests pgTAP : points à recharger (0027).
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(51);

create function pg_temp.login(p_id uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;
create function pg_temp.new_order(p_id uuid, p_subtotal integer) returns void language sql as $$
  insert into public.orders (id, customer_id, shop_id, status, subtotal_dzd, delivery_fee_dzd, total_dzd,
    shop_amount_dzd, driver_amount_dzd, platform_amount_dzd, delivery_address, delivery_lat, delivery_lng)
  values (p_id, '00000000-0000-0000-0000-000000000901', '00000000-0000-0000-0000-0000000009a1', 'pending',
    p_subtotal, 250, p_subtotal + 250, p_subtotal, 250, 0, 'Blida', 36.47, 2.83);
$$;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000901', 'client@test.dz'),
  ('00000000-0000-0000-0000-000000000902', 'boutique@test.dz'),
  ('00000000-0000-0000-0000-000000000903', 'livreur@test.dz'),
  ('00000000-0000-0000-0000-000000000904', 'admin@test.dz'),
  ('00000000-0000-0000-0000-000000000905', 'boutique2@test.dz'),
  ('00000000-0000-0000-0000-000000000906', 'livreur2@test.dz');
update profiles set role = 'boutique' where id in ('00000000-0000-0000-0000-000000000902', '00000000-0000-0000-0000-000000000905');
update profiles set role = 'livreur', phone = '0770000001' where id in ('00000000-0000-0000-0000-000000000903', '00000000-0000-0000-0000-000000000906');
update profiles set role = 'admin' where id = '00000000-0000-0000-0000-000000000904';

-- Calcul
select results_eq(
  $$ select private.points_cost(x) from unnest(array[50, 100, 250, 1450, 2000, 5300]) x $$,
  $$ values (1), (1), (2), (14), (20), (53) $$, '1 point par tranche entière de 100 DA, minimum 1');

-- Ouverture des comptes et essai
insert into shops (id, owner_id, name, address, lat, lng, phone, is_open) values
  ('00000000-0000-0000-0000-0000000009a1', '00000000-0000-0000-0000-000000000902', 'A', 'Blida', 36.47, 2.83, '0660000001', true);
select is((select trial_ends_at from points_accounts where user_id = '00000000-0000-0000-0000-000000000902'),
  now() + interval '30 days', 'Boutique créée : 30 jours d''essai');
insert into shops (id, owner_id, name, address, lat, lng, phone, is_open) values
  ('00000000-0000-0000-0000-0000000009a2', '00000000-0000-0000-0000-000000000905', 'B', 'Blida', 36.47, 2.83, '0660000001', true);
select is((select trial_ends_at from points_accounts where user_id = '00000000-0000-0000-0000-000000000905'),
  now(), 'Même téléphone : pas de deuxième essai');
insert into driver_profiles (id, vehicle_type, verification_status) values ('00000000-0000-0000-0000-000000000903', 'moto', 'pending');
select is((select count(*)::int from points_accounts where user_id = '00000000-0000-0000-0000-000000000903'), 0, 'Livreur pas encore validé : pas de compte');
update driver_profiles set verification_status = 'approved' where id = '00000000-0000-0000-0000-000000000903';
update driver_profiles set is_online = true where id = '00000000-0000-0000-0000-000000000903';
select is((select trial_ends_at from points_accounts where user_id = '00000000-0000-0000-0000-000000000903'),
  now() + interval '30 days', 'Livreur validé : 30 jours d''essai');
insert into driver_profiles (id, vehicle_type, verification_status) values ('00000000-0000-0000-0000-000000000906', 'moto', 'approved');
select is((select trial_ends_at from points_accounts where user_id = '00000000-0000-0000-0000-000000000906'), now(), 'Livreur, même téléphone : pas de deuxième essai');

-- Essai : rien n'est retiré, le coût est noté
select pg_temp.new_order('00000000-0000-0000-0000-0000000009c1', 1450);
select pg_temp.login('00000000-0000-0000-0000-000000000902');
select lives_ok($$ select shop_accept_order('00000000-0000-0000-0000-0000000009c1') $$, 'Pendant l''essai : la boutique accepte sans point');
select lives_ok($$ select shop_mark_ready('00000000-0000-0000-0000-0000000009c1') $$, 'Prête');
select pg_temp.login('00000000-0000-0000-0000-000000000903');
select lives_ok($$ select driver_accept_order('00000000-0000-0000-0000-0000000009c1') $$, 'Pendant l''essai : le livreur accepte sans point');
reset role;
update orders set status = 'delivered', delivered_at = now() where id = '00000000-0000-0000-0000-0000000009c1';
select results_eq(
  $$ select user_id, points, cost from points_entries where order_id = '00000000-0000-0000-0000-0000000009c1' order by user_id $$,
  $$ values ('00000000-0000-0000-0000-000000000902'::uuid, 0, 14), ('00000000-0000-0000-0000-000000000903'::uuid, 0, 2) $$,
  'Essai : 0 point retiré, coûts 14 et 2 notés');
select is((select sum(balance)::int from points_accounts), 0, 'Essai : soldes inchangés');

-- Fin de l'essai, solde à zéro
update points_accounts set trial_ends_at = now() - interval '1 minute';
select private.close_shops_without_points();
select ok(not (select is_open from shops where id = '00000000-0000-0000-0000-0000000009a1'), 'Fin d''essai sans point : la boutique se ferme');
select throws_ok($$ select pg_temp.new_order('00000000-0000-0000-0000-0000000009c2', 2000) $$,
  'P0001', 'Cette boutique ne prend pas de commande pour le moment', 'Le client ne peut pas commander chez une boutique sans point');
select pg_temp.login('00000000-0000-0000-0000-000000000902');
select throws_ok($$ update shops set is_open = true where id = '00000000-0000-0000-0000-0000000009a1' $$,
  'P0001', 'Vous n''avez plus assez de points : rechargez pour continuer', 'Pas d''ouverture sans point');

-- Demande de recharge
select throws_ok($$ select request_recharge(1234, 'especes') $$, 'P0001', 'Choisissez une recharge de la liste', 'Montant libre refusé');
select throws_ok($$ select request_recharge(1000, 'baridimob', ' ') $$, 'P0001', 'Indiquez la référence de votre paiement BaridiMob', 'BaridiMob : référence obligatoire');
select throws_ok($$ select request_recharge(1000, 'carte') $$, 'P0001', 'Choisissez un moyen de paiement', 'Moyen inconnu refusé');
select is((select points from request_recharge(500, 'baridimob', 'TX-1')), 50, 'Demande de 500 DA : 50 points');
select throws_ok($$ select request_recharge(500, 'especes') $$, 'P0001', 'Vous avez déjà une demande en attente', 'Une demande à la fois');
select is((select balance from get_my_points()), 0, 'Une demande n''ajoute rien avant confirmation');
select throws_ok($$ select admin_review_recharge((select id from recharge_requests limit 1), true) $$,
  'P0001', 'Réservé aux administrateurs', 'La boutique ne confirme pas sa propre recharge');
select throws_ok($$ select admin_recharge_points('00000000-0000-0000-0000-000000000902', 5000) $$, 'P0001', 'Réservé aux administrateurs', 'Pas de recharge par soi-même');
select throws_ok($$ select admin_adjust_points('00000000-0000-0000-0000-000000000902', 100, 'x') $$, 'P0001', 'Réservé aux administrateurs', 'Pas de correction par soi-même');
select throws_ok($$ select admin_extend_trial('00000000-0000-0000-0000-000000000902', 30) $$, 'P0001', 'Réservé aux administrateurs', 'Pas de prolongation par soi-même');
select throws_ok($$ update points_accounts set balance = 1000 $$, '42501', null, 'Solde non modifiable directement');
select throws_ok($$ insert into points_entries (user_id, kind, points) values ('00000000-0000-0000-0000-000000000902', 'recharge', 9) $$, '42501', null, 'Historique non modifiable directement');
select throws_ok($$ update recharge_requests set status = 'approved' $$, '42501', null, 'Demande non modifiable directement');
select pg_temp.login('00000000-0000-0000-0000-000000000903');
select is((select count(*)::int from recharge_requests) + (select count(*)::int from points_accounts where user_id <> '00000000-0000-0000-0000-000000000903')
  + (select count(*)::int from points_entries where user_id <> '00000000-0000-0000-0000-000000000903'), 0, 'Personne ne voit les points des autres');
select pg_temp.login('00000000-0000-0000-0000-000000000901');
select throws_ok($$ select request_recharge(500, 'especes') $$, 'P0001', 'Réservé aux boutiques et aux livreurs', 'Un client n''a pas de points');

-- L'admin confirme
select pg_temp.login('00000000-0000-0000-0000-000000000904');
select throws_ok($$ select admin_review_recharge((select id from recharge_requests limit 1), false) $$, 'P0001', 'Indiquez le motif du refus', 'Refus : motif obligatoire');
select is((select status from admin_review_recharge((select id from recharge_requests limit 1), true)), 'approved', 'Recharge confirmée');
select throws_ok($$ select admin_review_recharge((select id from recharge_requests limit 1), true) $$, 'P0001', 'Cette demande est déjà traitée', 'Pas de double confirmation');
select is((select balance from points_accounts where user_id = '00000000-0000-0000-0000-000000000902'), 50, 'Solde : 50 points');

-- Commandes payantes : la réservation limite le découvert à une commande
select pg_temp.login('00000000-0000-0000-0000-000000000902');
select lives_ok($$ update shops set is_open = true where id = '00000000-0000-0000-0000-0000000009a1' $$, 'Rechargée : la boutique rouvre');
reset role;
select pg_temp.new_order('00000000-0000-0000-0000-0000000009c3', 2000);
select pg_temp.new_order('00000000-0000-0000-0000-0000000009c4', 4000);
select pg_temp.new_order('00000000-0000-0000-0000-0000000009c5', 300);
select pg_temp.login('00000000-0000-0000-0000-000000000902');
select lives_ok($$ select shop_accept_order('00000000-0000-0000-0000-0000000009c3') $$, '50 points : commande à 20 acceptée');
select results_eq($$ select balance, reserved, can_accept from get_my_points() $$, $$ values (50, 20, true) $$, '20 points mis de côté');
select lives_ok($$ select shop_accept_order('00000000-0000-0000-0000-0000000009c4') $$, '30 points libres : commande à 40 acceptée (léger découvert)');
select throws_ok($$ select shop_accept_order('00000000-0000-0000-0000-0000000009c5') $$,
  'P0001', 'Vous n''avez plus assez de points : rechargez pour continuer', 'Plus de point libre : refus');
select ok(not (select is_open from shops where id = '00000000-0000-0000-0000-0000000009a1'), 'Plus de point libre : boutique fermée');
select lives_ok($$ select shop_reject_order('00000000-0000-0000-0000-0000000009c4', 'Rupture') $$, 'Annulation');
select results_eq($$ select balance, reserved, can_accept from get_my_points() $$, $$ values (50, 20, true) $$, 'Annulée : ses points sont rendus');
select lives_ok($$ select shop_mark_ready('00000000-0000-0000-0000-0000000009c3') $$, 'Prête');

-- Livreur sans point
select pg_temp.login('00000000-0000-0000-0000-000000000903');
select throws_ok($$ select driver_accept_order('00000000-0000-0000-0000-0000000009c3') $$,
  'P0001', 'Vous n''avez plus assez de points : rechargez pour continuer', 'Livreur sans point : pas de course');
select throws_ok($$ select driver_counter_offer('00000000-0000-0000-0000-0000000009c3', 300) $$,
  'P0001', 'Vous n''avez plus assez de points : rechargez pour continuer', 'Livreur sans point : pas de contre-offre');
select pg_temp.login('00000000-0000-0000-0000-000000000904');
select lives_ok($$ select admin_recharge_points('00000000-0000-0000-0000-000000000903', 5000, 'espèces') $$, 'Recharge en main propre');
select pg_temp.login('00000000-0000-0000-0000-000000000903');
select lives_ok($$ select driver_accept_order('00000000-0000-0000-0000-0000000009c3') $$, 'Rechargé : il prend la course');
reset role;
update orders set status = 'delivered', delivered_at = now() where id = '00000000-0000-0000-0000-0000000009c3';
select results_eq(
  $$ select balance from points_accounts where user_id in ('00000000-0000-0000-0000-000000000902', '00000000-0000-0000-0000-000000000903') order by user_id $$,
  $$ values (30), (548) $$, 'Livrée : 20 points à la boutique, 2 au livreur');
select ok((select bool_and(a.balance = (select coalesce(sum(points), 0) from points_entries e where e.user_id = a.user_id)) from points_accounts a),
  'Chaque solde est la somme de son historique');

-- Horaires de la boutique (droit oublié en 0022) et corrections de l'admin
select pg_temp.login('00000000-0000-0000-0000-000000000902');
select lives_ok($$ update shops set opening_hours = '[null,{"open":"08:00","close":"20:00"},null,null,null,null,null]' where owner_id = '00000000-0000-0000-0000-000000000902' $$,
  'La boutique enregistre ses horaires');
select pg_temp.login('00000000-0000-0000-0000-000000000904');
select throws_ok($$ select admin_adjust_points('00000000-0000-0000-0000-000000000902', -5, ' ') $$, 'P0001', 'Indiquez le motif de la correction', 'Correction : motif obligatoire');
select is(admin_extend_trial('00000000-0000-0000-0000-000000000902', 30), now() + interval '30 days', 'Essai prolongé de 30 jours');

select * from finish();
rollback;
