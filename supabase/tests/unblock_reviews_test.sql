-- Tests pgTAP : sortir d'une commande bloquée, avis anonymes, types de boutiques.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(23);

create function pg_temp.login(p_id uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000e01', 'client@test.dz'),
  ('00000000-0000-0000-0000-000000000e02', 'karim@test.dz'),
  ('00000000-0000-0000-0000-000000000e03', 'samir@test.dz'),
  ('00000000-0000-0000-0000-000000000e04', 'boutique@test.dz');
update profiles set role = 'livreur' where id in ('00000000-0000-0000-0000-000000000e02', '00000000-0000-0000-0000-000000000e03');
update profiles set role = 'boutique' where id = '00000000-0000-0000-0000-000000000e04';
insert into driver_profiles (id, vehicle_type, is_online, verification_status) values
  ('00000000-0000-0000-0000-000000000e02', 'moto', true, 'approved'),
  ('00000000-0000-0000-0000-000000000e03', 'vélo', true, 'approved');
insert into shops (id, owner_id, name, address, lat, lng, is_open) values
  ('00000000-0000-0000-0000-0000000005e1', '00000000-0000-0000-0000-000000000e04', 'Test', 'Rue A', 36.47, 2.83, true);

select pg_temp.login('00000000-0000-0000-0000-000000000e01');
create temp table t_o as select id from create_errand('A', 35.09, -1.86, 'B', 35.08, -1.80, 'Sac', 300);
grant select on t_o to authenticated;

-- Karim prend la course, envoie sa position et un message, puis la rend
select pg_temp.login('00000000-0000-0000-0000-000000000e02');
select driver_accept_order((select id from t_o));
insert into order_tracking (order_id, driver_id, lat, lng) values ((select id from t_o), auth.uid(), 35.09, -1.86);
select send_order_message((select id from t_o), 'J''arrive');
select throws_ok($$ select driver_fail_order((select id from t_o), 'Panne') $$, 'P0001',
  'Cette course ne peut pas être arrêtée à cette étape', 'Avant la récupération, on rend la course');

select pg_temp.login('00000000-0000-0000-0000-000000000e03');
select throws_ok($$ select driver_release_order((select id from t_o)) $$, 'P0001',
  'Course introuvable', 'Un autre livreur ne peut pas rendre la course');

select pg_temp.login('00000000-0000-0000-0000-000000000e02');
select results_eq(
  $$ select status::text, driver_id, assigned_at from driver_release_order((select id from t_o)) $$,
  $$ values ('ready', null::uuid, null::timestamptz) $$, 'La course rendue repart aux livreurs');
reset role;
select is((select count(*)::int from order_tracking where order_id = (select id from t_o)), 0, 'Position effacée');
select is((select count(*)::int from order_messages where order_id = (select id from t_o)), 0, 'Messages effacés');

-- Samir la reprend et peut envoyer sa position
select pg_temp.login('00000000-0000-0000-0000-000000000e03');
select lives_ok($$ select driver_accept_order((select id from t_o)) $$, 'Un autre livreur prend la course');
select lives_ok($$ insert into order_tracking (order_id, driver_id, lat, lng)
  values ((select id from t_o), auth.uid(), 35.09, -1.86) $$, 'Le nouveau livreur envoie sa position');
select mark_picked_up((select id from t_o));
select throws_ok($$ select driver_release_order((select id from t_o)) $$, 'P0001',
  'La commande est déjà récupérée : livrez-la ou signalez un problème', 'Pas de retour après la récupération');
select throws_ok($$ select driver_fail_order((select id from t_o), '  ') $$, 'P0001',
  'Indiquez ce qui s''est passé', 'Motif obligatoire');
select results_eq(
  $$ select status::text, cancel_reason, cancelled_by::text from driver_fail_order((select id from t_o), ' Client absent ') $$,
  $$ values ('failed', 'Client absent', 'livreur') $$, 'Livraison impossible, avec le motif');
select throws_ok($$ select driver_fail_order((select id from t_o), 'Encore') $$, 'P0001',
  'Cette course ne peut pas être arrêtée à cette étape', 'Une course terminée ne change plus');

-- Le livreur n'est plus bloqué : il prend une autre course et la livre
select pg_temp.login('00000000-0000-0000-0000-000000000e01');
create temp table t_o2 as select id from create_errand('A', 35.09, -1.86, 'B', 35.08, -1.80, 'Sac', 300);
grant select on t_o2 to authenticated;
select pg_temp.login('00000000-0000-0000-0000-000000000e03');
select lives_ok($$ select driver_accept_order((select id from t_o2)) $$, 'Le livreur peut reprendre une course');
select mark_picked_up((select id from t_o2));
reset role;
create temp table t_code as select code from delivery_codes where order_id = (select id from t_o2);
grant select on t_code to authenticated;
select pg_temp.login('00000000-0000-0000-0000-000000000e03');
select confirm_delivery((select id from t_o2), (select code from t_code), 300);

-- Avis : le livreur lit la note et le commentaire, jamais l'auteur
select pg_temp.login('00000000-0000-0000-0000-000000000e01');
select rate_order((select id from t_o2), 4, 'Rapide');
select is((select count(*)::int from ratings), 1, 'L''auteur relit sa note');
select pg_temp.login('00000000-0000-0000-0000-000000000e03');
select is((select count(*)::int from ratings), 0, 'Le livreur ne lit pas la ligne (elle nomme l''auteur)');
select results_eq($$ select stars, comment, month from get_my_reviews() $$,
  $$ values (4, 'Rapide', date_trunc('month', now() at time zone 'Africa/Algiers')::date) $$, 'Avis reçu : note, commentaire et mois');
select pg_temp.login('00000000-0000-0000-0000-000000000e02');
select is((select count(*)::int from get_my_reviews()), 0, 'Chacun ne voit que ses propres avis');

-- Le client annule une commande en boutique tant qu'elle n'est pas acceptée
reset role;
insert into orders (id, customer_id, shop_id, status, subtotal_dzd, delivery_fee_dzd, total_dzd, shop_amount_dzd, driver_amount_dzd, platform_amount_dzd, delivery_address, delivery_lat, delivery_lng) values
  ('00000000-0000-0000-0000-0000000006e1', '00000000-0000-0000-0000-000000000e01', '00000000-0000-0000-0000-0000000005e1', 'pending', 100, 200, 300, 100, 150, 50, 'B', 36.47, 2.83),
  ('00000000-0000-0000-0000-0000000006e2', '00000000-0000-0000-0000-000000000e01', '00000000-0000-0000-0000-0000000005e1', 'accepted', 100, 200, 300, 100, 150, 50, 'B', 36.47, 2.83);
select pg_temp.login('00000000-0000-0000-0000-000000000e02');
select throws_ok($$ select customer_cancel_order('00000000-0000-0000-0000-0000000006e1') $$, 'P0001',
  null, 'Seul le client de la commande peut l''annuler');
select pg_temp.login('00000000-0000-0000-0000-000000000e01');
select results_eq($$ select status::text, cancelled_by::text from customer_cancel_order('00000000-0000-0000-0000-0000000006e1') $$,
  $$ values ('cancelled', 'client') $$, 'Le client annule une commande en attente');
select throws_ok($$ select customer_cancel_order('00000000-0000-0000-0000-0000000006e2') $$, 'P0001',
  'Annulation impossible : la boutique a déjà accepté la commande', 'Trop tard une fois acceptée');

-- Types de boutiques
reset role;
select lives_ok($$ update shops set category = 'pharmacie' $$, 'Nouveau type accepté');
select throws_ok($$ update shops set category = 'inconnu' $$, '23514', null, 'Type inconnu refusé');

-- Visiteur non connecté
set local role anon;
select throws_ok($$ select * from get_my_reviews() $$, '42501', null, 'Un visiteur ne lit pas les avis');
select throws_ok($$ select driver_release_order('00000000-0000-0000-0000-0000000006e2') $$, '42501', null, 'Un visiteur ne rend pas de course');

select * from finish();
rollback;
