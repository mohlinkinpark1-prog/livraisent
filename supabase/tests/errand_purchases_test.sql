-- Tests pgTAP : livraisons libres avec achats avancés par le livreur.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(11);

create function pg_temp.login(p_id uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000d01', 'client-achat@test.dz'),
  ('00000000-0000-0000-0000-000000000d02', 'livreur-achat@test.dz');
update profiles set phone = '0555000021' where id = '00000000-0000-0000-0000-000000000d01';
insert into client_confirmations (user_id, phone) values ('00000000-0000-0000-0000-000000000d01', '0555000021');
update profiles set role = 'livreur', full_name = 'Nadir K' where id = '00000000-0000-0000-0000-000000000d02';
insert into driver_profiles (id, vehicle_type, is_online, verification_status) values
  ('00000000-0000-0000-0000-000000000d02', 'moto', true, 'approved');

select pg_temp.login('00000000-0000-0000-0000-000000000d01');
select throws_ok(
  $$ select create_errand('Marché', 35.09, -1.86, 'Maison', 35.08, -1.80, '2 kg de tomates', 300, null, null, null, 20000) $$,
  'P0001', 'Budget d''achat entre 1 et 10000 DA', 'Budget plafonné');
create temp table t_o as
  select id, purchase_budget_dzd from create_errand('Marché', 35.09, -1.86, 'Maison', 35.08, -1.80, '2 kg de tomates', 300, null, null, null, 1500);
grant select on t_o to authenticated;
select is((select purchase_budget_dzd from t_o), 1500, 'Le budget est enregistré');

select pg_temp.login('00000000-0000-0000-0000-000000000d02');
select driver_accept_order((select id from t_o));
select throws_ok($$ select mark_picked_up((select id from t_o)) $$, 'P0001',
  'Enregistrez d''abord le montant des achats et la photo du ticket', 'Pas de départ sans achats');
select throws_ok($$ select record_errand_purchase((select id from t_o), 900) $$, 'P0001',
  'Ajoutez la photo du ticket de caisse', 'Ticket obligatoire');

-- Dépôt du ticket : seulement au bon endroit
select lives_ok(
  $$ insert into storage.objects (bucket_id, name, owner) values ('errand-receipts', (select id from t_o)::text || '/ticket', auth.uid()) $$,
  'Le livreur dépose le ticket');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner) values ('errand-receipts', gen_random_uuid()::text || '/ticket', auth.uid()) $$,
  '42501', null, 'Pas de ticket sur la course d''un autre');

select throws_ok($$ select record_errand_purchase((select id from t_o), 2000) $$, 'P0001',
  'Le montant dépasse le budget du client (1500 DA)', 'Montant limité au budget');
select results_eq(
  $$ select subtotal_dzd, total_dzd, driver_amount_dzd from record_errand_purchase((select id from t_o), 900) $$,
  $$ values (900, 1200, 1200) $$, 'Achats + livraison à encaisser, reversés au livreur');
select lives_ok($$ select mark_picked_up((select id from t_o)) $$, 'Le livreur part après les achats');

-- Le client voit le ticket ; un inconnu non
select pg_temp.login('00000000-0000-0000-0000-000000000d01');
select is((select count(*)::int from storage.objects where bucket_id = 'errand-receipts'), 1, 'Le client voit le ticket');
reset role;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000000d03', 'autre@test.dz');
select pg_temp.login('00000000-0000-0000-0000-000000000d03');
select is((select count(*)::int from storage.objects where bucket_id = 'errand-receipts'), 0, 'Un autre client ne le voit pas');

select * from finish();
rollback;
