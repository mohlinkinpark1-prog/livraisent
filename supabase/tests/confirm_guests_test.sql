-- Tests pgTAP : confirmation des clients sans compte (0028).
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(14);

create function pg_temp.login(p_id uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;
create function pg_temp.errand() returns uuid language sql as $$
  select id from public.create_errand('Marché', 35.09, -1.86, 'Maison', 35.08, -1.80, '2 kg de tomates', 300, null, null, null, 1500);
$$;

insert into auth.users (id, email, is_anonymous, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000e01', null, true, '{"full_name":"Invité","phone":"0555000001"}'),
  ('00000000-0000-0000-0000-000000000e02', 'inscrit@test.dz', false, '{"full_name":"Inscrit","phone":"0555000002"}'),
  ('00000000-0000-0000-0000-000000000e03', 'livreur-c@test.dz', false, '{"full_name":"Livreur","phone":"0555000003"}'),
  ('00000000-0000-0000-0000-000000000e04', 'admin-c@test.dz', false, '{"full_name":"Admin","phone":"0555000004"}');
update profiles set role = 'livreur' where id = '00000000-0000-0000-0000-000000000e03';
update profiles set role = 'admin' where id = '00000000-0000-0000-0000-000000000e04';
insert into driver_profiles (id, vehicle_type, is_online, verification_status) values
  ('00000000-0000-0000-0000-000000000e03', 'moto', true, 'approved');
create temp table t_o (n int, id uuid);
grant all on t_o to authenticated;

select pg_temp.login('00000000-0000-0000-0000-000000000e02');
insert into t_o select 0, pg_temp.errand();
select is((select needs_confirmation from orders where id = (select id from t_o where n = 0)), false, 'Client inscrit : rien à confirmer');

select pg_temp.login('00000000-0000-0000-0000-000000000e01');
insert into t_o select 1, pg_temp.errand();
insert into t_o select 2, pg_temp.errand();
select is((select needs_confirmation from orders where id = (select id from t_o where n = 1)), true, 'Invité : à confirmer');
select throws_ok($$ select confirm_client((select id from t_o where n = 1)) $$, 'P0001', 'Commande introuvable', 'L''invité ne se confirme pas lui-même');
select throws_ok($$ select * from client_confirmations $$, '42501', null, 'Table des confirmations fermée');

select pg_temp.login('00000000-0000-0000-0000-000000000e03');
select throws_ok($$ select confirm_client((select id from t_o where n = 1)) $$, 'P0001', 'Commande introuvable', 'Un livreur sans la course ne confirme pas');
select lives_ok($$ select driver_accept_order((select id from t_o where n = 1)) $$, 'La course peut être prise avant la confirmation');
insert into storage.objects (bucket_id, name, owner) values ('errand-receipts', (select id from t_o where n = 1)::text || '/ticket', auth.uid());
select throws_ok($$ select record_errand_purchase((select id from t_o where n = 1), 900) $$, 'P0001',
  'Client pas encore confirmé : attendez sa réponse avant d''acheter ou de récupérer', 'Pas d''achat avant la confirmation');
reset role;
select throws_ok($$ update orders set status = 'picked_up' where id = (select id from t_o where n = 1) $$, 'P0001',
  'Client pas encore confirmé : attendez sa réponse avant d''acheter ou de récupérer', 'Pas de récupération avant la confirmation');

select pg_temp.login('00000000-0000-0000-0000-000000000e03');
select is((select count(*)::int from confirm_client((select id from t_o where n = 1))), 2, 'Le livreur de la course confirme : toutes les commandes du client sont débloquées');
select lives_ok($$ select record_errand_purchase((select id from t_o where n = 1), 900) $$, 'Achat possible après la confirmation');

select pg_temp.login('00000000-0000-0000-0000-000000000e01');
insert into t_o select 3, pg_temp.errand();
select is((select needs_confirmation from orders where id = (select id from t_o where n = 3)), false, 'Commande suivante : déjà confirmé');
update profiles set phone = '0555000009' where id = auth.uid();
insert into t_o select 4, pg_temp.errand();
select is((select needs_confirmation from orders where id = (select id from t_o where n = 4)), true, 'Numéro changé : à confirmer de nouveau');

select pg_temp.login('00000000-0000-0000-0000-000000000e04');
select is((select count(*)::int from confirm_client((select id from t_o where n = 4))), 1, 'L''admin confirme');
select is((select count(*)::int from confirm_client((select id from t_o where n = 4))), 0, 'Confirmer deux fois ne fait rien');

select * from finish();
rollback;
