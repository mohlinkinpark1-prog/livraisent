-- Tests pgTAP : import d'une liste de produits par la boutique.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(15);

create function pg_temp.login(p_id uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000e01', 'boutique-import@test.dz'),
  ('00000000-0000-0000-0000-000000000e02', 'client-import@test.dz');
update profiles set role = 'boutique' where id = '00000000-0000-0000-0000-000000000e01';
insert into shops (id, owner_id, name, address, lat, lng, is_open) values
  ('00000000-0000-0000-0000-000000000ea1', '00000000-0000-0000-0000-000000000e01', 'Import', 'Alger', 36.75, 3.05, true);
insert into products (id, shop_id, name, price_dzd, description, promo_price_dzd) values
  ('00000000-0000-0000-0000-000000000eb1', '00000000-0000-0000-0000-000000000ea1', 'Café moulu', 400, 'Paquet 250 g', 350),
  ('00000000-0000-0000-0000-000000000eb2', '00000000-0000-0000-0000-000000000ea1', 'Sucre', 120, null, null),
  ('00000000-0000-0000-0000-000000000eb3', '00000000-0000-0000-0000-000000000ea1', 'Lait', 60, null, null),
  ('00000000-0000-0000-0000-000000000eb4', '00000000-0000-0000-0000-000000000ea1', 'lait ', 65, null, null);

select ok(private.product_key('  Café   MOULU ') = private.product_key('cafe moulu'), 'Nom reconnu sans casse, accents ni espaces');

select pg_temp.login('00000000-0000-0000-0000-000000000e02');
select throws_ok($$ select import_products('[{"name":"Pain","price_dzd":20}]') $$, 'P0001', 'Boutique introuvable', 'Un client sans boutique ne peut pas importer');

select pg_temp.login('00000000-0000-0000-0000-000000000e01');
select throws_ok($$ select import_products('[]') $$, 'P0001', 'Le fichier ne contient aucun produit', 'Fichier vide refusé');

create temp table r as select import_products('[
  {"name":"cafe moulu","price_dzd":300},
  {"name":"Sucre","price_dzd":120},
  {"name":"Pain","price_dzd":20,"description":"Baguette","is_available":false},
  {"name":"PAIN","price_dzd":25},
  {"name":"Lait","price_dzd":70},
  {"name":"Riz","price_dzd":0},
  {"name":"","price_dzd":10},
  {"name":"Huile","price_dzd":500,"image_url":"https://evil.example/x.png"}
]') as res;
grant select on r to authenticated;

select is((select (res ->> 'created')::int from r), 2, 'Deux produits créés (Pain, Huile)');
select is((select (res ->> 'updated')::int from r), 1, 'Un produit mis à jour (Café)');
select is((select (res ->> 'unchanged')::int from r), 1, 'Un produit identique (Sucre)');
select is((select jsonb_array_length(res -> 'skipped') from r), 4, 'Quatre lignes ignorées (doublon, ambigu, prix, nom)');
select is((select price_dzd from products where id = '00000000-0000-0000-0000-000000000eb1'), 300, 'Prix du café mis à jour sans doublon');
select is((select promo_price_dzd from products where id = '00000000-0000-0000-0000-000000000eb1'), null::int, 'Promo plus chère que le nouveau prix arrêtée');
select is((select description from products where id = '00000000-0000-0000-0000-000000000eb1'), 'Paquet 250 g', 'Description gardée quand le fichier n''en donne pas');
select is((select count(*)::int from products where shop_id = '00000000-0000-0000-0000-000000000ea1' and private.product_key(name) = 'pain'), 1, 'Pas de doublon pour Pain');
select is((select image_url from products where name = 'Huile'), null, 'Photo venant d''un autre site ignorée');

select is((select (import_products('[{"name":"Sucre","price_dzd":999}]', false) ->> 'unchanged')::int), 1, 'Mode sans mise à jour : produit existant laissé tel quel');
select is((select price_dzd from products where id = '00000000-0000-0000-0000-000000000eb2'), 120, 'Le prix du sucre n''a pas changé');

update products set is_available = false where id = '00000000-0000-0000-0000-000000000eb2';
select import_products('[{"name":"Sucre","price_dzd":130}]');
select ok((select not is_available from products where id = '00000000-0000-0000-0000-000000000eb2'), 'Disponibilité gardée quand le fichier ne la donne pas');

select * from finish();
rollback;
