-- Tests pgTAP : adresses (0041), produit manquant (0042), choix et zones (0043).
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(31);

create function pg_temp.login(p_id uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;
create function pg_temp.buy(p_items jsonb, p_lat double precision default 36.48) returns public.orders language sql as $$
  select create_order('00000000-0000-0000-0000-0000000020a1', p_items, 'Cité', p_lat, 2.83, null, 200);
$$;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000002001', 'client@test.dz'),
  ('00000000-0000-0000-0000-000000002002', 'autre@test.dz'),
  ('00000000-0000-0000-0000-000000002003', 'boutique@test.dz');
update profiles set role = 'boutique' where id = '00000000-0000-0000-0000-000000002003';
insert into shops (id, owner_id, name, address, lat, lng, is_open) values
  ('00000000-0000-0000-0000-0000000020a1', '00000000-0000-0000-0000-000000002003', 'A', 'Blida', 36.47, 2.83, true);
insert into products (id, shop_id, name, price_dzd) values
  ('00000000-0000-0000-0000-0000000020b1', '00000000-0000-0000-0000-0000000020a1', 'Pizza', 500),
  ('00000000-0000-0000-0000-0000000020b2', '00000000-0000-0000-0000-0000000020a1', 'Eau', 40);
insert into platform_settings (key, value) values ('platform_commission_pct', '10') on conflict (key) do update set value = excluded.value;

-- Adresses
select pg_temp.login('00000000-0000-0000-0000-000000002001');
select lives_ok($$ insert into saved_addresses (label, address, lat, lng) values ('Maison', 'Cité', 36.4, 2.8) $$, 'Enregistre une adresse');
select throws_ok($$ insert into saved_addresses (user_id, label, address, lat, lng) values ('00000000-0000-0000-0000-000000002002', 'X', 'Cité', 36.4, 2.8) $$, '42501', null, 'Pas pour un autre');
insert into saved_addresses (label, address, lat, lng) select 'A' || i, 'Cité', 36.4, 2.8 from generate_series(1, 9) i;
select throws_ok($$ insert into saved_addresses (label, address, lat, lng) values ('Trop', 'Cité', 36.4, 2.8) $$, 'P0001', null, 'Dix au plus');
select lives_ok($$ insert into saved_addresses (label, address, lat, lng) values ('Maison', 'Ailleurs', 36.4, 2.8)
  on conflict (user_id, label) do update set address = excluded.address $$, 'Remplacer reste possible à dix');
select pg_temp.login('00000000-0000-0000-0000-000000002002');
select is((select count(*)::int from saved_addresses), 0, 'Les adresses des autres sont privées');

-- Choix : saisie par la boutique
select pg_temp.login('00000000-0000-0000-0000-000000002003');
select lives_ok($$ update products set options = '[{"name":"Taille","multiple":false,"choices":[{"name":"M","price_dzd":0},{"name":"L","price_dzd":200}]},
  {"name":"Suppléments","multiple":true,"choices":[{"name":"Fromage","price_dzd":100},{"name":"Olives","price_dzd":50}]}]'
  where id = '00000000-0000-0000-0000-0000000020b1' $$, 'La boutique propose des choix');
select throws_ok($$ update products set options = '[{"name":"T","multiple":false,"choices":[{"name":"M","price_dzd":-5}]}]' where id = '00000000-0000-0000-0000-0000000020b1' $$,
  'P0001', 'Choix invalides', 'Pas de prix négatif');
select throws_ok($$ update products set options = '[{"name":"T","multiple":false,"choices":[{"name":"M","price_dzd":0},{"name":"M","price_dzd":0}]}]' where id = '00000000-0000-0000-0000-0000000020b1' $$,
  'P0001', 'Deux choix portent le même nom', 'Pas de doublon');

-- Choix : commande
select pg_temp.login('00000000-0000-0000-0000-000000002001');
select throws_ok($$ select pg_temp.buy('[{"product_id":"00000000-0000-0000-0000-0000000020b1","quantity":1}]') $$, 'P0001', 'Refaites votre choix pour : Pizza', 'La taille est obligatoire');
select throws_ok($$ select pg_temp.buy('[{"product_id":"00000000-0000-0000-0000-0000000020b1","quantity":1,"choices":{"Taille":["M","L"]}}]') $$, 'P0001', 'Refaites votre choix pour : Pizza', 'Une seule taille');
select throws_ok($$ select pg_temp.buy('[{"product_id":"00000000-0000-0000-0000-0000000020b1","quantity":1,"choices":{"Taille":["XL"]}}]') $$, 'P0001', 'Refaites votre choix pour : Pizza', 'Taille inconnue');
select throws_ok($$ select pg_temp.buy('[{"product_id":"00000000-0000-0000-0000-0000000020b2","quantity":1,"choices":{"Taille":["M"]}}]') $$, 'P0001', 'Refaites votre choix pour : Eau', 'Choix inconnu du produit');
create temp table o on commit drop as select * from pg_temp.buy('[
  {"product_id":"00000000-0000-0000-0000-0000000020b1","quantity":1,"choices":{"Taille":["L"],"Suppléments":["Olives","Fromage"]}},
  {"product_id":"00000000-0000-0000-0000-0000000020b1","quantity":1,"choices":{"Suppléments":["Fromage","Olives"],"Taille":["L"]}},
  {"product_id":"00000000-0000-0000-0000-0000000020b1","quantity":1,"choices":{"Taille":["M"]}},
  {"product_id":"00000000-0000-0000-0000-0000000020b2","quantity":2}]');
grant select on o to authenticated;
select results_eq('select product_name, unit_price_dzd, quantity from order_items where order_id = (select id from o) order by unit_price_dzd',
  $$ values ('Eau', 40, 2), ('Pizza (M)', 500, 1), ('Pizza (L, Fromage, Olives)', 850, 2) $$, 'Une ligne par choix, au bon prix');
select is((select subtotal_dzd from o), 2280, 'Sous-total');

-- Produit manquant
select throws_ok($$ select shop_report_missing((select id from o), array(select id from order_items where product_name = 'Eau')) $$, 'P0001', 'Commande introuvable', 'Réservé à la boutique');
select pg_temp.login('00000000-0000-0000-0000-000000002003');
select throws_ok($$ select shop_report_missing((select id from o), '{}') $$, 'P0001', 'Choisissez au moins un produit', 'Il faut un produit');
select throws_ok($$ select shop_report_missing((select id from o), array(select id from order_items where order_id = (select id from o))) $$, 'P0001', 'Il ne reste aucun produit : annulez plutôt la commande', 'Pas tout');
select lives_ok($$ select shop_report_missing((select id from o), array(select id from order_items where product_name = 'Pizza (M)')) $$, 'Signale la pizza M');
select is((select status::text from orders where id = (select id from o)), 'accepted', 'Signaler accepte le reste');
select throws_ok($$ select shop_mark_ready((select id from o)) $$, 'P0001', 'Attendez la réponse du client sur le produit manquant', 'Rien ne part avant la réponse');
select pg_temp.login('00000000-0000-0000-0000-000000002002');
select throws_ok($$ select customer_answer_missing((select id from o), true) $$, 'P0001', 'Cette question n''attend plus de réponse', 'Seul le client répond');
select pg_temp.login('00000000-0000-0000-0000-000000002001');
select lives_ok($$ select customer_answer_missing((select id from o), true) $$, 'Le client continue');
select results_eq('select subtotal_dzd, platform_amount_dzd, shop_amount_dzd, driver_amount_dzd, total_dzd from orders where id = (select id from o)',
  'values (1780, 178, 1602, 200, 1980)', 'Montants recalculés');
select is((select count(*)::int from order_items where order_id = (select id from o)), 2, 'La ligne manquante est retirée');
select pg_temp.login('00000000-0000-0000-0000-000000002003');
select lives_ok($$ select shop_mark_ready((select id from o)) $$, 'La commande peut partir');
select pg_temp.login('00000000-0000-0000-0000-000000002001');
create temp table o2 on commit drop as select * from pg_temp.buy('[{"product_id":"00000000-0000-0000-0000-0000000020b1","quantity":1,"choices":{"Taille":["M"]}},{"product_id":"00000000-0000-0000-0000-0000000020b2","quantity":1}]');
grant select on o2 to authenticated;
select pg_temp.login('00000000-0000-0000-0000-000000002003');
select shop_report_missing((select id from o2), array(select id from order_items where order_id = (select id from o2) and product_name = 'Eau'));
select pg_temp.login('00000000-0000-0000-0000-000000002001');
select customer_answer_missing((select id from o2), false);
select is((select status::text from orders where id = (select id from o2)), 'cancelled', 'Ou il annule');

-- Zone
select pg_temp.login('00000000-0000-0000-0000-000000002003');
select lives_ok($$ update shops set max_distance_km = 10 where owner_id = auth.uid() $$, 'La boutique fixe sa zone');
select throws_ok($$ update shops set max_distance_km = 0 where owner_id = auth.uid() $$, '23514', null, 'Au moins 1 km');
select pg_temp.login('00000000-0000-0000-0000-000000002001');
select throws_ok($$ select pg_temp.buy('[{"product_id":"00000000-0000-0000-0000-0000000020b2","quantity":1}]', 36.55) $$, 'P0001', 'Cette boutique ne livre pas aussi loin', '9 km à vol d''oiseau : trop loin par la route');
select lives_ok($$ select pg_temp.buy('[{"product_id":"00000000-0000-0000-0000-0000000020b2","quantity":1}]', 36.53) $$, 'Dans la zone');

-- Compte vidé
reset role;
update orders set status = 'cancelled' where customer_id = '00000000-0000-0000-0000-000000002001';
select pg_temp.login('00000000-0000-0000-0000-000000002001');
select delete_my_account();
reset role;
select is((select count(*)::int from saved_addresses), 0, 'Plus d''adresses');

select * from finish();
rollback;
