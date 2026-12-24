-- Tests pgTAP : contrôle des comptes (0031).
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(29);

create function pg_temp.login(p_id uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;
create function pg_temp.u(n int) returns uuid language sql immutable as $$ select ('00000000-0000-0000-0000-000000000f0' || n)::uuid $$;
grant execute on function pg_temp.u(int) to authenticated, service_role;

insert into auth.users (id, email, is_anonymous, raw_user_meta_data) values
  (pg_temp.u(1), 'admin-f@test.dz', false, '{"full_name":"Admin"}'),
  (pg_temp.u(2), 'client-f@test.dz', false, '{"full_name":"Client 100%","phone":"0555000012"}'),
  (pg_temp.u(3), 'boutique-f@test.dz', false, '{"full_name":"Patron","phone":"0555000013"}'),
  (pg_temp.u(4), 'livreur-f@test.dz', false, '{"full_name":"Livreur","phone":"0555000014"}'),
  (pg_temp.u(5), null, true, '{"full_name":"Invité","phone":"0555000015"}'),
  (pg_temp.u(6), 'vide-f@test.dz', false, '{"full_name":"Sans commande","phone":"0555000016"}');
update profiles set role = 'admin' where id = pg_temp.u(1);
update profiles set role = 'boutique' where id = pg_temp.u(3);
update profiles set role = 'livreur' where id = pg_temp.u(4);
insert into shops (id, owner_id, name, address, lat, lng, phone, is_open) values
  ('00000000-0000-0000-0000-000000000fa1', pg_temp.u(3), 'Chez Patron', 'Blida', 36.4, 2.8, '0555000013', true);
insert into driver_profiles (id, vehicle_type, verification_status, plate_number) values (pg_temp.u(4), 'moto', 'approved', '12345 116 16');
insert into auth.identities values (pg_temp.u(2));
insert into orders (id, customer_id, shop_id, driver_id, status, subtotal_dzd, delivery_fee_dzd, total_dzd, shop_amount_dzd, driver_amount_dzd, platform_amount_dzd, delivery_address, delivery_lat, delivery_lng)
values ('00000000-0000-0000-0000-000000000fc1', pg_temp.u(2), '00000000-0000-0000-0000-000000000fa1', pg_temp.u(4), 'assigned', 1000, 200, 1200, 1000, 200, 0, 'Blida', 36.4, 2.8);

-- Un non-admin est refusé
select pg_temp.login(pg_temp.u(2));
select throws_ok($$ select * from admin_list_accounts() $$, 'P0001', 'Réservé aux administrateurs', 'Liste fermée aux clients');
select throws_ok($$ select admin_update_account(pg_temp.u(3), 'X', null) $$, 'P0001', 'Réservé aux administrateurs', 'Correction fermée aux clients');
select throws_ok($$ select admin_delete_account(pg_temp.u(3)) $$, 'P0001', 'Réservé aux administrateurs', 'Suppression fermée aux clients');
select throws_ok($$ select confirm_client_by_whatsapp('0555000015', array['x']) $$, '42501', null, 'Confirmation automatique réservée au serveur');

-- Liste et recherche
select pg_temp.login(pg_temp.u(1));
select is((select count(*)::int from admin_list_accounts()), 6, 'L''admin voit tous les comptes');
select is((select count(*)::int from admin_list_accounts('0555 00 00 12')), 1, 'Recherche par numéro avec espaces');
select is((select id from admin_list_accounts('%')), pg_temp.u(2), 'Le signe % est cherché tel quel');
select is((select id from admin_list_accounts('chez patron')), pg_temp.u(3), 'Recherche par nom de boutique');
select is((select count(*)::int from admin_list_accounts(null, 'client')), 3, 'Filtre par rôle');
select is((select open_orders::int from admin_list_accounts(null, null, pg_temp.u(3))), 1, 'Commandes en cours de la boutique');

-- Corrections
select lives_ok($$ select admin_update_account(pg_temp.u(2), ' Amine ', '0555000022') $$, 'Nom et téléphone corrigés');
select throws_ok($$ select admin_update_account(pg_temp.u(2), 'Amine', '12') $$, 'P0001', 'Numéro de téléphone invalide (ex. 0555123456)', 'Mauvais numéro refusé');
select lives_ok($$ select admin_update_shop(pg_temp.u(3), 'Nouveau nom', null, '0555000013', 'epicerie', 'Alger', 36.7, 3.0) $$, 'Boutique corrigée');
select lives_ok($$ select admin_update_driver(pg_temp.u(4), 'scooter', '99999-116-16') $$, 'Livreur corrigé');
select is((select verification_status from driver_profiles where id = pg_temp.u(4)), 'approved', 'Corrigé par l''admin : reste validé');

-- Suppression
select throws_ok($$ select admin_delete_account(pg_temp.u(1)) $$, 'P0001', 'Un compte admin ne se supprime pas ici', 'Pas de suppression d''un admin');
select throws_ok($$ select admin_delete_account(pg_temp.u(3)) $$, 'P0001', 'Ce compte a une commande en cours : terminez-la ou annulez-la d''abord', 'Pas de suppression pendant une commande');
select pg_temp.login(pg_temp.u(4));
select throws_ok($$ select update_my_vehicle('voiture', '12345 116 16') $$, 'P0001', 'Terminez votre course avant de changer de véhicule', 'Pas de changement pendant une course');
reset role;
update orders set status = 'cancelled' where id = '00000000-0000-0000-0000-000000000fc1';
select pg_temp.login(pg_temp.u(4));
select lives_ok($$ select update_my_vehicle('voiture', '12345 116 16') $$, 'Le livreur change de véhicule');
select is((select verification_status from driver_profiles where id = pg_temp.u(4)), 'none', 'Documents à revérifier');
select pg_temp.login(pg_temp.u(2));
select lives_ok($$ select delete_my_account() $$, 'Le client supprime son compte');
reset role;
select is((select full_name || coalesce(phone, '') || is_active from profiles where id = pg_temp.u(2)), 'Compte suppriméfalse', 'Avec des commandes : compte vidé');
select ok((select email like 'supprime-%' and raw_user_meta_data = '{}' from auth.users where id = pg_temp.u(2))
  and not exists (select 1 from auth.identities where user_id = pg_temp.u(2)), 'E-mail et connexion effacés');
select pg_temp.login(pg_temp.u(1));
select lives_ok($$ select admin_delete_account(pg_temp.u(6)) $$, 'Suppression par l''admin');
reset role;
select ok(not exists (select 1 from auth.users where id = pg_temp.u(6)), 'Sans commande : plus rien');

-- Confirmation automatique
insert into orders (id, customer_id, kind, status, subtotal_dzd, delivery_fee_dzd, total_dzd, shop_amount_dzd, driver_amount_dzd, platform_amount_dzd, delivery_address, delivery_lat, delivery_lng, pickup_address, pickup_lat, pickup_lng, item_description)
values ('abcdef01-0000-0000-0000-000000000fc2', pg_temp.u(5), 'errand', 'ready', 0, 300, 300, 0, 300, 0, 'Blida', 36.4, 2.8, 'Marché', 36.4, 2.8, 'Un sac');
set local role service_role;
select is((select count(*)::int from confirm_client_by_whatsapp('0555000099', array['abcdef01'])), 0, 'Un autre numéro ne confirme pas');
select is((select count(*)::int from confirm_client_by_whatsapp('0555000015', array['00000000'])), 0, 'Sans la bonne commande, rien');
select is((select count(*)::int from confirm_client_by_whatsapp('0555000015', array['abcdef01'])), 1, 'Bon numéro et bonne commande : confirmé');
reset role;
select is((select needs_confirmation from orders where id = 'abcdef01-0000-0000-0000-000000000fc2'), false, 'La course est débloquée');

select * from finish();
rollback;
