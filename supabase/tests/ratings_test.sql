-- Tests pgTAP : notes et avis, fiche publique.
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
  ('00000000-0000-0000-0000-000000000a01', 'client@test.dz'),
  ('00000000-0000-0000-0000-000000000a02', 'livreur@test.dz'),
  ('00000000-0000-0000-0000-000000000a03', 'autre@test.dz');
update profiles set full_name = 'Fouzi Benali' where id = '00000000-0000-0000-0000-000000000a01';
update profiles set role = 'livreur', full_name = 'Karim Haddad', phone = '0555000111'
  where id = '00000000-0000-0000-0000-000000000a02';
insert into driver_profiles (id, vehicle_type, is_online) values ('00000000-0000-0000-0000-000000000a02', 'scooter', true);
-- Comptes livreurs déjà vérifiés (voir driver_verification_test.sql)
update driver_profiles set verification_status = 'approved';

-- Une course libre : créée, prise, puis encore en cours
select pg_temp.login('00000000-0000-0000-0000-000000000a01');
create temp table t_o as
  select id from create_errand('Cité 200 logements', 35.09, -1.86, 'Sidi Amar', 35.08, -1.80, 'Un sac', 300);
grant select on t_o to authenticated;
select pg_temp.login('00000000-0000-0000-0000-000000000a02');
select driver_accept_order((select id from t_o));
select mark_picked_up((select id from t_o));

select pg_temp.login('00000000-0000-0000-0000-000000000a01');
select throws_ok($$ select rate_order((select id from t_o), 5) $$, 'P0001',
  'Vous pourrez noter une fois la commande livrée', 'Pas de note avant la livraison');

-- Livraison avec le code
reset role;
create temp table t_code as select code from delivery_codes where order_id = (select id from t_o);
grant select on t_code to authenticated;
select pg_temp.login('00000000-0000-0000-0000-000000000a02');
select confirm_delivery((select id from t_o), (select code from t_code), 300);

-- Le client note le livreur
select pg_temp.login('00000000-0000-0000-0000-000000000a01');
select throws_ok($$ select rate_order((select id from t_o), 6) $$, 'P0001',
  'Choisissez une note de 1 à 5 étoiles', 'Note hors 1-5 refusée');
select throws_ok($$ select rate_order((select id from t_o), 4, repeat('x', 301)) $$, 'P0001',
  'Commentaire trop long (300 caractères au plus)', 'Commentaire trop long refusé');
select results_eq(
  $$ select rater_role, ratee_id, stars::int, comment from rate_order((select id from t_o), 4, '  Rapide et poli  ') $$,
  $$ values ('client', '00000000-0000-0000-0000-000000000a02'::uuid, 4, 'Rapide et poli') $$,
  'Le client note le livreur');
select throws_ok($$ select rate_order((select id from t_o), 5) $$, 'P0001',
  'Vous avez déjà noté cette commande', 'Une seule note par commande');
select throws_ok($$ insert into ratings (order_id, rater_id, ratee_id, rater_role, stars)
  values ((select id from t_o), '00000000-0000-0000-0000-000000000a01', '00000000-0000-0000-0000-000000000a02', 'client', 5) $$,
  '42501', null, 'Pas d''écriture directe dans la table');

-- Le livreur note le client
select pg_temp.login('00000000-0000-0000-0000-000000000a02');
select results_eq(
  $$ select rater_role, ratee_id, stars::int, comment from rate_order((select id from t_o), 5, '') $$,
  $$ values ('livreur', '00000000-0000-0000-0000-000000000a01'::uuid, 5, null::text) $$,
  'Le livreur note le client');
select is((select count(*)::int from ratings), 1, 'Le livreur ne lit que la note qu''il a donnée (avis reçus : get_my_reviews)');

-- Une autre personne ne peut ni noter ni lire
select pg_temp.login('00000000-0000-0000-0000-000000000a03');
select throws_ok($$ select rate_order((select id from t_o), 1) $$, 'P0001',
  'Commande introuvable', 'Un inconnu ne peut pas noter');
select is((select count(*)::int from ratings), 0, 'Un inconnu ne lit pas les notes');

-- Fiche publique
select results_eq(
  $$ select first_name, role, rating_avg, rating_count, deliveries_count, vehicle_type
     from get_user_cards(array['00000000-0000-0000-0000-000000000a02'::uuid]) $$,
  $$ values ('Karim', 'livreur', 4.0::numeric, 1, 1, 'scooter') $$,
  'Fiche du livreur : prénom, note, courses, véhicule');
select results_eq(
  $$ select first_name, role, rating_avg, rating_count, deliveries_count, vehicle_type
     from get_user_cards(array['00000000-0000-0000-0000-000000000a01'::uuid]) $$,
  $$ values ('Fouzi', 'client', 5.0::numeric, 1, 1, null::text) $$,
  'Fiche du client : prénom, note, commandes livrées');
select is(
  (select count(*)::int from get_user_cards(array['00000000-0000-0000-0000-000000000a03'::uuid])),
  1, 'Une personne sans note a une fiche');
select is(
  (select rating_avg from get_user_cards(array['00000000-0000-0000-0000-000000000a03'::uuid])),
  null, 'Sans note, pas de moyenne');

-- Délai de 7 jours
reset role;
update orders set delivered_at = now() - interval '8 days' where id = (select id from t_o);
delete from ratings where rater_id = '00000000-0000-0000-0000-000000000a01';
select pg_temp.login('00000000-0000-0000-0000-000000000a01');
select throws_ok($$ select rate_order((select id from t_o), 3) $$, 'P0001',
  'Le délai pour noter cette commande est dépassé', 'Plus de note après 7 jours');

-- Anonyme : pas de fiche
reset role;
set local role anon;
select throws_ok($$ select * from get_user_cards(array['00000000-0000-0000-0000-000000000a02'::uuid]) $$,
  '42501', null, 'Un visiteur anonyme ne lit pas les fiches');

select * from finish();
rollback;
