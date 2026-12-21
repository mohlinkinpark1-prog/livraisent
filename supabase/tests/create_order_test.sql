-- Tests pgTAP : create_order (prix relus en base, règles boutique/produits, partage).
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
  ('00000000-0000-0000-0000-000000000201', 'client@test.dz'),
  ('00000000-0000-0000-0000-000000000202', 'boutique-ouverte@test.dz'),
  ('00000000-0000-0000-0000-000000000203', 'boutique-fermee@test.dz');
update profiles set role = 'boutique' where id in ('00000000-0000-0000-0000-000000000202', '00000000-0000-0000-0000-000000000203');

insert into shops (id, owner_id, name, address, lat, lng, is_open) values
  ('00000000-0000-0000-0000-0000000002a1', '00000000-0000-0000-0000-000000000202', 'Ouverte', 'Alger', 36.75, 3.05, true),
  ('00000000-0000-0000-0000-0000000002a2', '00000000-0000-0000-0000-000000000203', 'Fermée', 'Alger', 36.76, 3.06, false);

insert into products (id, shop_id, name, price_dzd, is_available) values
  ('00000000-0000-0000-0000-0000000002b1', '00000000-0000-0000-0000-0000000002a1', 'Lait 1 L', 120, true),
  ('00000000-0000-0000-0000-0000000002b2', '00000000-0000-0000-0000-0000000002a1', 'Pain', 20, true),
  ('00000000-0000-0000-0000-0000000002b3', '00000000-0000-0000-0000-0000000002a1', 'Épuisé', 50, false),
  ('00000000-0000-0000-0000-0000000002b4', '00000000-0000-0000-0000-0000000002a2', 'Autre boutique', 70, true);

create temp table result (id uuid);
grant all on result to authenticated;

select pg_temp.login('00000000-0000-0000-0000-000000000201');

-- 1. Commande valide : prix relus en base, lignes dupliquées regroupées
insert into result
select (create_order(
  '00000000-0000-0000-0000-0000000002a1',
  '[{"product_id": "00000000-0000-0000-0000-0000000002b1", "quantity": 2, "price_dzd": 1},
    {"product_id": "00000000-0000-0000-0000-0000000002b2", "quantity": 3},
    {"product_id": "00000000-0000-0000-0000-0000000002b2", "quantity": 2}]',
  'Cité 5 Juillet, Bab Ezzouar', 36.7213, 3.1828, 'Bâtiment B, 3e étage'
)).id;

select results_eq(
  $$ select status::text, subtotal_dzd, delivery_fee_dzd, total_dzd, shop_amount_dzd, driver_amount_dzd, platform_amount_dzd
     from orders where id = (select id from result) $$,
  $$ values ('pending', 340, 200, 540, 340, 200, 0) $$,
  'Total = prix en base (2×120 + 5×20) + 200 DA de frais, prix envoyé par le client ignoré'
);
select results_eq(
  $$ select product_name, unit_price_dzd, quantity, line_total_dzd from order_items
     where order_id = (select id from result) order by product_name $$,
  $$ values ('Lait 1 L', 120, 2, 240), ('Pain', 20, 5, 100) $$,
  'Les lignes gardent le nom et le prix du moment, quantités regroupées'
);
select matches((select code from delivery_codes where order_id = (select id from result)), '^\d{4}$', 'Un code de livraison à 4 chiffres est créé');
select is((select customer_id from orders where id = (select id from result)), auth.uid(), 'La commande appartient au client connecté');
select is((select notes from orders where id = (select id from result)), 'Bâtiment B, 3e étage', 'Les indications pour le livreur sont gardées');

-- 2. Refus
select throws_ok(
  $$ select create_order('00000000-0000-0000-0000-0000000002a2',
       '[{"product_id": "00000000-0000-0000-0000-0000000002b4", "quantity": 1}]', 'Alger', 36.75, 3.05) $$,
  'P0001', 'Boutique fermée', 'Refuse une boutique fermée'
);
select throws_ok(
  $$ select create_order('00000000-0000-0000-0000-0000000002a1',
       '[{"product_id": "00000000-0000-0000-0000-0000000002b4", "quantity": 1}]', 'Alger', 36.75, 3.05) $$,
  'P0001', 'Produit introuvable dans cette boutique', 'Refuse un produit d''une autre boutique'
);
select throws_ok(
  $$ select create_order('00000000-0000-0000-0000-0000000002a1',
       '[{"product_id": "00000000-0000-0000-0000-0000000002b3", "quantity": 1}]', 'Alger', 36.75, 3.05) $$,
  'P0001', 'Produit indisponible : Épuisé', 'Rejette un produit rendu indisponible entre-temps'
);
select throws_ok(
  $$ select create_order('00000000-0000-0000-0000-0000000002a1', '[]', 'Alger', 36.75, 3.05) $$,
  'P0001', 'Panier vide', 'Refuse un panier vide'
);
select throws_ok(
  $$ select create_order('00000000-0000-0000-0000-0000000002a1',
       '[{"product_id": "00000000-0000-0000-0000-0000000002b1", "quantity": 0}]', 'Alger', 36.75, 3.05) $$,
  'P0001', 'Quantité invalide', 'Refuse une quantité nulle'
);
select throws_ok(
  $$ select create_order('00000000-0000-0000-0000-0000000002a1',
       '[{"product_id": "00000000-0000-0000-0000-0000000002b1", "quantity": 1.5}]', 'Alger', 36.75, 3.05) $$,
  'P0001', 'Quantité invalide', 'Refuse une quantité non entière'
);
select throws_ok(
  $$ select create_order('00000000-0000-0000-0000-0000000002a1',
       '[{"product_id": "00000000-0000-0000-0000-0000000002b1", "quantity": 1}]', 'Paris', 48.85, 2.35) $$,
  'P0001', 'Adresse hors de la zone de livraison', 'Refuse une adresse hors d''Algérie'
);
select throws_ok(
  $$ select create_order('00000000-0000-0000-0000-0000000002a1',
       '[{"product_id": "00000000-0000-0000-0000-0000000002b1", "quantity": 1}]', '  ', 36.75, 3.05) $$,
  'P0001', 'Adresse de livraison obligatoire', 'Refuse une adresse vide'
);

-- 3. Commission : lue dans platform_settings, figée sur la commande
reset role;
update platform_settings set value = '5' where key = 'platform_commission_pct';
select pg_temp.login('00000000-0000-0000-0000-000000000201');
select results_eq(
  $$ select shop_amount_dzd, driver_amount_dzd, platform_amount_dzd, total_dzd from create_order(
       '00000000-0000-0000-0000-0000000002a1',
       '[{"product_id": "00000000-0000-0000-0000-0000000002b1", "quantity": 1}]', 'Alger', 36.75, 3.05) $$,
  $$ values (114, 200, 6, 320) $$,
  'Commission de 5 % : part boutique 114, livreur 200, plateforme 6 (arrondi au dinar)'
);

-- 4. Pas d'accès anonyme, pas d'écriture directe
reset role;
set local role anon;
select throws_ok(
  $$ select create_order('00000000-0000-0000-0000-0000000002a1',
       '[{"product_id": "00000000-0000-0000-0000-0000000002b1", "quantity": 1}]', 'Alger', 36.75, 3.05) $$,
  '42501', null, 'Un visiteur non connecté ne peut pas commander'
);
reset role;
select pg_temp.login('00000000-0000-0000-0000-000000000201');
select throws_ok(
  $$ insert into delivery_codes (order_id, code) values ((select id from result), '0000') $$,
  '42501', null, 'Le client ne peut pas écrire son code de livraison'
);

reset role;
select * from finish();
rollback;
