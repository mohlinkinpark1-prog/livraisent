-- Tests pgTAP : invités non notés, classement des livreurs, courses non prises.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(14);

create function pg_temp.login(p_id uuid, p_anon boolean default false) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated', 'is_anonymous', p_anon)::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;

insert into auth.users (id, email, is_anonymous) values
  ('00000000-0000-0000-0000-000000000c01', null, true),
  ('00000000-0000-0000-0000-000000000c02', 'karim@test.dz', false),
  ('00000000-0000-0000-0000-000000000c03', 'samir@test.dz', false),
  ('00000000-0000-0000-0000-000000000c04', 'client@test.dz', false);
update profiles set phone = '0555123456' where id = '00000000-0000-0000-0000-000000000c01';
update profiles set role = 'livreur', full_name = 'Karim H' where id = '00000000-0000-0000-0000-000000000c02';
update profiles set role = 'livreur', full_name = 'Samir B' where id = '00000000-0000-0000-0000-000000000c03';
insert into driver_profiles (id, vehicle_type, is_online, verification_status) values
  ('00000000-0000-0000-0000-000000000c02', 'moto', true, 'approved'),
  ('00000000-0000-0000-0000-000000000c03', 'vélo', true, 'approved');

-- Un invité commande, Karim livre
select pg_temp.login('00000000-0000-0000-0000-000000000c01', true);
create temp table t_o as select id from create_errand('A', 35.09, -1.86, 'B', 35.08, -1.80, 'Sac', 300, '0555123456');
grant select, update on t_o to authenticated;
select pg_temp.login('00000000-0000-0000-0000-000000000c02');
select driver_accept_order((select id from t_o));
select confirm_client((select id from t_o));
select mark_picked_up((select id from t_o));
reset role;
create temp table t_code as select code from delivery_codes where order_id = (select id from t_o);
grant select on t_code to authenticated;
select pg_temp.login('00000000-0000-0000-0000-000000000c02');
select confirm_delivery((select id from t_o), (select code from t_code), 300);

select throws_ok($$ select rate_order((select id from t_o), 5) $$, 'P0001',
  'Ce client a commandé sans compte : il ne peut pas être noté', 'Le livreur ne note pas un invité');
select is((select is_guest from get_user_cards(array['00000000-0000-0000-0000-000000000c01'::uuid])), true,
  'La fiche dit que c''est un invité');
select pg_temp.login('00000000-0000-0000-0000-000000000c01', true);
select is((select stars::int from rate_order((select id from t_o), 4)), 4, 'L''invité peut quand même noter le livreur');

-- Classement : Karim (noté) avant Samir (pas de note), aucun téléphone
select pg_temp.login('00000000-0000-0000-0000-000000000c04');
select results_eq(
  $$ select rank, first_name, vehicle_type, rating_avg, rating_count, deliveries_count from get_driver_ranking() $$,
  $$ values (1, 'Karim', 'moto', 4.0::numeric, 1, 1), (2, 'Samir', 'vélo', null::numeric, 0, 0) $$,
  'Classement par note, prénom seulement');
reset role;
update driver_profiles set verification_status = 'pending' where id = '00000000-0000-0000-0000-000000000c03';
select pg_temp.login('00000000-0000-0000-0000-000000000c04');
select is((select count(*)::int from get_driver_ranking()), 1, 'Un livreur non vérifié n''est pas classé');
reset role;
set local role anon;
select throws_ok($$ select * from get_driver_ranking() $$, '42501', null, 'Un visiteur anonyme ne voit pas le classement');
reset role;
update driver_profiles set verification_status = 'approved' where id = '00000000-0000-0000-0000-000000000c03';

-- Courses non prises
select pg_temp.login('00000000-0000-0000-0000-000000000c04');
create temp table t_new as select id from create_errand('A', 35.09, -1.86, 'B', 35.08, -1.80, 'Neuve', 300);
create temp table t_old as select id from create_errand('A', 35.09, -1.86, 'B', 35.08, -1.80, 'Vieille', 300);
create temp table t_dead as select id from create_errand('A', 35.09, -1.86, 'B', 35.08, -1.80, 'Morte', 300);
reset role;
update orders set ready_at = now() - interval '12 minutes' where id = (select id from t_old);
update orders set ready_at = now() - interval '31 minutes' where id = (select id from t_dead);
select private.process_order_timeouts();

select is((select status::text from orders where id = (select id from t_new)), 'ready', 'Une course récente reste ouverte');
select isnt((select renotified_at from orders where id = (select id from t_old)), null, 'À 10 min, la course est relancée');
select results_eq($$ select status::text, cancel_reason from orders where id = (select id from t_dead) $$,
  $$ values ('cancelled', 'Aucun livreur n''a pris la course à temps') $$, 'À 30 min, la course est annulée');
select results_eq(
  $$ select kind from order_timeout_events where order_id in ((select id from t_old), (select id from t_dead)) order by kind $$,
  $$ values ('expired'), ('reminder') $$, 'Une notification à envoyer pour chacune');

select private.process_order_timeouts();
select is((select count(*)::int from order_timeout_events), 2, 'Pas de deuxième relance');

-- Les événements : réservés au rôle service, récupérés une seule fois
select pg_temp.login('00000000-0000-0000-0000-000000000c04');
select throws_ok($$ select * from claim_order_timeout_events() $$, '42501', null, 'Un client ne lit pas les événements');
reset role;
set local role service_role;
select is((select count(*)::int from claim_order_timeout_events()), 2, 'L''app récupère les deux événements');
select is((select count(*)::int from claim_order_timeout_events()), 0, 'Et ne les récupère qu''une fois');

select * from finish();
rollback;
