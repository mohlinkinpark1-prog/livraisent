-- Tests pgTAP : achats réservés aux comptes, plafond progressif, une demande à la fois.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(17);

create function pg_temp.login(p_id uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;
create function pg_temp.buy(p_budget integer) returns public.orders language sql as $$
  select public.create_errand('Marché', 35.09, -1.86, 'Maison', 35.08, -1.80, 'Pain', 300, null, null, null, p_budget);
$$;

insert into auth.users (id, email, is_anonymous, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000e01', 'client-plafond@test.dz', false, '{"phone":"0555000011"}'),
  ('00000000-0000-0000-0000-000000000e02', null, true, '{"phone":"0555000012"}'),
  ('00000000-0000-0000-0000-000000000e03', 'livreur-plafond@test.dz', false, '{}'),
  ('00000000-0000-0000-0000-000000000e04', 'sans-numero@test.dz', false, '{}');
update profiles set role = 'livreur' where id = '00000000-0000-0000-0000-000000000e03';
insert into driver_profiles (id, vehicle_type, verification_status) values
  ('00000000-0000-0000-0000-000000000e03', 'moto', 'approved');

-- Invité : pas d'achats, mais un colis reste possible
select pg_temp.login('00000000-0000-0000-0000-000000000e02');
select is(my_purchase_limit(), 0, 'Invité : plafond à 0');
select throws_ok($$ select pg_temp.buy(500) $$, 'P0001', 'Créez un compte pour demander des achats', 'Invité refusé');
select lives_ok($$ select pg_temp.buy(null) $$, 'Un invité envoie toujours un colis');

-- Compte sans numéro
select pg_temp.login('00000000-0000-0000-0000-000000000e04');
select throws_ok($$ select pg_temp.buy(500) $$, 'P0001', 'Ajoutez votre numéro WhatsApp pour demander des achats', 'Numéro obligatoire');

-- Nouveau client : 2 000 DA
select pg_temp.login('00000000-0000-0000-0000-000000000e01');
select is(my_purchase_limit(), 2000, 'Nouveau client : 2 000 DA');
select throws_ok($$ select pg_temp.buy(2001) $$, 'P0001', 'Votre budget d''achat est limité à 2000 DA pour le moment', 'Au-dessus du plafond');
select lives_ok($$ select pg_temp.buy(2000) $$, 'Au plafond : accepté');
select throws_ok($$ select pg_temp.buy(100) $$, 'P0001', 'Vous avez déjà une demande d''achats en cours', 'Une seule à la fois');
select lives_ok($$ select pg_temp.buy(null) $$, 'Un colis simple reste possible en même temps');

-- Confirmation WhatsApp : pour les achats, pas pour le colis
select is((select needs_confirmation from orders where purchase_budget_dzd = 2000), true, 'Premier achat : numéro à confirmer');
select is((select needs_confirmation from orders where purchase_budget_dzd is null and customer_id = auth.uid()), false, 'Colis avec compte : rien à confirmer');
reset role;
update orders set status = 'assigned', driver_id = '00000000-0000-0000-0000-000000000e03' where purchase_budget_dzd = 2000;
select pg_temp.login('00000000-0000-0000-0000-000000000e03');
select is((select count(*)::int from confirm_client((select id from orders where purchase_budget_dzd = 2000))), 1, 'Le livreur confirme le client');

-- Le plafond monte avec les commandes livrées, pas avec les annulées
reset role;
update orders set status = 'cancelled' where customer_id = '00000000-0000-0000-0000-000000000e01';
select pg_temp.login('00000000-0000-0000-0000-000000000e01');
select is(my_purchase_limit(), 2000, 'Une annulation n''augmente rien');
reset role;
update orders set status = 'delivered', driver_id = '00000000-0000-0000-0000-000000000e03' where customer_id = '00000000-0000-0000-0000-000000000e01';
select pg_temp.login('00000000-0000-0000-0000-000000000e01');
select is(my_purchase_limit(), 4000, 'Deux livraisons : 4 000 DA');
select lives_ok($$ select pg_temp.buy(4000) $$, 'Nouvelle demande une fois la première livrée');

-- Jamais au-dessus du maximum général
reset role;
update platform_settings set value = '3000' where key = 'errand_purchase_max_dzd';
select pg_temp.login('00000000-0000-0000-0000-000000000e01');
select is((select needs_confirmation from orders where purchase_budget_dzd = 4000), false, 'Achat suivant : déjà confirmé');
select is(my_purchase_limit(), 3000, 'Le maximum général reste le plus fort');

select * from finish();
rollback;
