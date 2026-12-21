-- Tests pgTAP : messagerie client ↔ livreur et livraisons libres programmées.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(16);

create function pg_temp.login(p_id uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000e01', 'client-chat@test.dz'),
  ('00000000-0000-0000-0000-000000000e02', 'livreur-chat@test.dz'),
  ('00000000-0000-0000-0000-000000000e03', 'autre-chat@test.dz');
update profiles set role = 'livreur' where id = '00000000-0000-0000-0000-000000000e02';
insert into driver_profiles (id, vehicle_type, is_online, verification_status) values
  ('00000000-0000-0000-0000-000000000e02', 'moto', true, 'approved');

-- Messagerie
select pg_temp.login('00000000-0000-0000-0000-000000000e01');
create temp table t_o as
  select id from create_errand('Marché', 35.09, -1.86, 'Maison', 35.08, -1.80, 'Un colis', 300);
grant select on t_o to authenticated;
select throws_ok($$ select send_order_message((select id from t_o), 'Bonjour') $$, 'P0001',
  'La messagerie est ouverte pendant la course', 'Pas de message avant qu''un livreur prenne la course');

select pg_temp.login('00000000-0000-0000-0000-000000000e02');
select driver_accept_order((select id from t_o));
select lives_ok($$ select send_order_message((select id from t_o), '  J''arrive dans 5 min  ') $$, 'Le livreur écrit');
select pg_temp.login('00000000-0000-0000-0000-000000000e01');
select lives_ok($$ select send_order_message((select id from t_o), 'Merci !') $$, 'Le client répond');
select throws_ok($$ select send_order_message((select id from t_o), '   ') $$, 'P0001', 'Écrivez un message', 'Message vide refusé');
select results_eq($$ select body from order_messages order by created_at, body $$,
  $$ values ('J''arrive dans 5 min'), ('Merci !') $$, 'Le client lit la conversation');
select throws_ok($$ insert into order_messages (order_id, sender_id, body) values ((select id from t_o), auth.uid(), 'x') $$,
  '42501', null, 'Pas d''écriture directe dans la table');

select pg_temp.login('00000000-0000-0000-0000-000000000e03');
select is((select count(*)::int from order_messages), 0, 'Un inconnu ne lit rien');
select throws_ok($$ select send_order_message((select id from t_o), 'Hé') $$, 'P0001', 'Commande introuvable', 'Un inconnu n''écrit pas');

-- Livraison programmée (le livreur a fini sa première course)
reset role;
update orders set status = 'delivered', picked_up_at = now(), delivered_at = now() where id = (select id from t_o);
select pg_temp.login('00000000-0000-0000-0000-000000000e01');
select throws_ok(
  $$ select create_errand('Marché', 35.09, -1.86, 'Maison', 35.08, -1.80, 'Un colis', 300, null, null, null, null, now() + interval '10 minutes') $$,
  'P0001', 'Programmez au moins 45 minutes à l''avance', 'Trop tôt');
select throws_ok(
  $$ select create_errand('Marché', 35.09, -1.86, 'Maison', 35.08, -1.80, 'Un colis', 300, null, null, null, null, now() + interval '8 days') $$,
  'P0001', 'Programmez au plus 7 jours à l''avance', 'Trop loin');
create temp table t_s as
  select id, ready_at, scheduled_for from create_errand('Marché', 35.09, -1.86, 'Maison', 35.08, -1.80, 'Un colis', 300,
    null, null, null, null, now() + interval '3 hours');
grant select on t_s to authenticated;
select is((select scheduled_for - ready_at from t_s), interval '30 minutes', 'Ouverture 30 min avant l''heure choisie');

select pg_temp.login('00000000-0000-0000-0000-000000000e02');
select throws_ok($$ select driver_accept_order((select id from t_s)) $$, 'P0001',
  'Course programmée : elle n''est pas encore ouverte', 'Pas de prise avant l''ouverture');
select throws_ok($$ select driver_counter_offer((select id from t_s), 500) $$, 'P0001',
  'Course programmée : elle n''est pas encore ouverte', 'Pas de contre-offre avant l''ouverture');

-- La tâche planifiée ouvre la course à l'heure et prévient les livreurs, une seule fois
reset role;
select private.process_order_timeouts();
select is((select count(*)::int from order_timeout_events where order_id = (select id from t_s)), 0, 'Rien avant l''ouverture');
update orders set ready_at = now() - interval '1 minute', scheduled_for = now() + interval '29 minutes' where id = (select id from t_s);
select private.process_order_timeouts();
select private.process_order_timeouts();
select results_eq($$ select kind from order_timeout_events where order_id = (select id from t_s) $$,
  $$ values ('ready'::text) $$, 'Livreurs prévenus une fois à l''ouverture');

select pg_temp.login('00000000-0000-0000-0000-000000000e02');
select lives_ok($$ select driver_accept_order((select id from t_s)) $$, 'Prise possible une fois ouverte');

select * from finish();
rollback;
