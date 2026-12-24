-- Tests pgTAP : commandes répétées (0057).
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(24);

create function pg_temp.login(p_id uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;

insert into auth.users (id, email, is_anonymous, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000005701', 'client@test.dz', false, '{"full_name":"Amine","phone":"0550000011"}'),
  ('00000000-0000-0000-0000-000000005702', null, true, '{"full_name":"Lina","phone":"0550000012"}'),
  ('00000000-0000-0000-0000-000000005703', 'boutique@test.dz', false, '{}');
update profiles set role = 'boutique' where id = '00000000-0000-0000-0000-000000005703';
insert into shops (id, owner_id, name, address, lat, lng, is_open) values
  ('00000000-0000-0000-0000-0000000057a1', '00000000-0000-0000-0000-000000005703', 'Boulangerie', 'Blida', 36.47, 2.83, true);
insert into products (id, shop_id, name, price_dzd) values
  ('00000000-0000-0000-0000-0000000057b1', '00000000-0000-0000-0000-0000000057a1', 'Baguette', 15);

-- Calendrier (jeudi 24/12/2026, 14 h à Alger)
select is(private.next_recurring_run('{4,5}', '07:00', '2026-12-24 14:00+01'), '2026-12-25 07:00+01'::timestamptz, 'Demain matin');
select is(private.next_recurring_run('{4}', '07:00', '2026-12-24 14:00+01'), '2026-12-31 07:00+01'::timestamptz, 'La semaine prochaine');
select is(private.next_recurring_run('{4}', '18:00', '2026-12-24 14:00+01'), '2026-12-24 18:00+01'::timestamptz, 'Ce soir');

select pg_temp.login('00000000-0000-0000-0000-000000005702');
create temp table g as select * from create_order('00000000-0000-0000-0000-0000000057a1', '[{"product_id":"00000000-0000-0000-0000-0000000057b1","quantity":1}]', 'Cité', 36.48, 2.83, null, 200);
select throws_ok($$ select repeat_order((select id from g), '{1}', '07:00') $$, 'P0001', 'Créez un compte avec votre numéro pour répéter une commande', 'Pas pour un invité');

select pg_temp.login('00000000-0000-0000-0000-000000005701');
create temp table o as select * from create_order('00000000-0000-0000-0000-0000000057a1', '[{"product_id":"00000000-0000-0000-0000-0000000057b1","quantity":4}]', 'Cité', 36.48, 2.83, 'Sonner', 200);
select set_order_place((select id from o), 'Portail vert', null);
select throws_ok($$ select repeat_order((select id from o), '{}', '07:00') $$, 'P0001', 'Choisissez au moins un jour', 'Au moins un jour');
select lives_ok($$ select repeat_order((select id from o), '{7,1,1}', '07:00') $$, 'Le client répète sa commande');
select results_eq($$ select summary, days::int[], landmark, is_active from recurring_orders $$, $$ values ('4 × Baguette', '{1,7}'::int[], 'Portail vert', true) $$, 'Contenu, jours et repère repris');
select throws_ok($$ update recurring_orders set delivery_fee_dzd = 1 $$, '42501', null, 'Pas d''écriture directe');
select pg_temp.login('00000000-0000-0000-0000-000000005702');
select is((select count(*)::int from recurring_orders), 0, 'Privées');
select throws_ok($$ select repeat_order((select id from o), '{1}', '07:00') $$, 'P0001', 'Commande introuvable', 'Pas la commande d''un autre');

-- Pas l'heure, puis l'heure
reset role;
select private.run_recurring_orders();
select is((select count(*)::int from orders where customer_id = '00000000-0000-0000-0000-000000005701'), 1, 'Rien avant l''heure');
update products set price_dzd = 20;
update recurring_orders set next_run_at = now();
select private.run_recurring_orders();
select results_eq($$ select status::text, subtotal_dzd, notes from orders where id = (select last_order_id from recurring_orders) $$,
  $$ values ('pending', 80, 'Sonner') $$, 'Commande passée au prix du jour');
select is((select landmark from order_places where order_id = (select last_order_id from recurring_orders)), 'Portail vert', 'Avec son repère');
select ok((select next_run_at > now() from recurring_orders), 'Prochain passage programmé');
select is(coalesce(current_setting('request.jwt.claims', true), ''), '', 'L''identité du client ne reste pas');
select is((select count(*)::int from claim_recurring_notices() where error is null and order_id is not null), 1, 'À annoncer une fois');
select is((select count(*)::int from claim_recurring_notices()), 0, 'Une seule fois');

-- La précédente n'est pas finie
update recurring_orders set next_run_at = now();
select private.run_recurring_orders();
select is((select last_error from recurring_orders), 'Votre commande précédente n''est pas terminée', 'Pas deux à la fois');

-- Boutique fermée, trois fois
update orders set status = 'cancelled';
update shops set is_open = false;
update recurring_orders set next_run_at = now(), failures = 0;
select private.run_recurring_orders();
select results_eq($$ select last_error, failures, is_active from recurring_orders $$, $$ values ('Boutique fermée', 1, true) $$, 'Boutique fermée : le client le saura');
update recurring_orders set next_run_at = now();
select private.run_recurring_orders();
update recurring_orders set next_run_at = now();
select private.run_recurring_orders();
select is((select is_active from recurring_orders), false, 'Arrêt après trois échecs');

-- Livraison impossible : arrêt, puis reprise par le client
update shops set is_open = true;
update recurring_orders set is_active = true;
update recurring_orders set last_order_id = (select id from o), next_run_at = now(), failures = 0;
alter table orders disable trigger user;
update orders set status = 'failed', driver_id = customer_id where id = (select id from o);
alter table orders enable trigger user;
select private.run_recurring_orders();
select results_eq($$ select last_error, is_active from recurring_orders $$, $$ values ('La dernière livraison n''a pas pu se faire', false) $$, 'Arrêt tout de suite');
select pg_temp.login('00000000-0000-0000-0000-000000005701');
select lives_ok($$ select update_recurring_order((select id from recurring_orders), '{1,2}', '08:00', true) $$, 'Le client reprend');
select is((select last_order_id from recurring_orders), null, 'Sans rester bloqué');
delete from recurring_orders;
select is((select count(*)::int from recurring_orders), 0, 'Le client supprime');

select * from finish();
rollback;
