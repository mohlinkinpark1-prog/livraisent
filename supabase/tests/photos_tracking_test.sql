-- Tests pgTAP : photo de la porte (0054), lien de suivi (0055), photo à la livraison (0056).
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(36);

create function pg_temp.login(p_id uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;

create function pg_temp.visitor() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('role', 'anon', true);
end;
$$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000005401', 'client@test.dz', '{"full_name":"Amine Belkacem"}'),
  ('00000000-0000-0000-0000-000000005402', 'autre@test.dz', '{}'),
  ('00000000-0000-0000-0000-000000005403', 'livreur@test.dz', '{"full_name":"Karim Mansouri"}'),
  ('00000000-0000-0000-0000-000000005404', 'livreur2@test.dz', '{}'),
  ('00000000-0000-0000-0000-000000005405', 'boutique@test.dz', '{}');
update profiles set role = 'livreur' where id in ('00000000-0000-0000-0000-000000005403', '00000000-0000-0000-0000-000000005404');
update profiles set role = 'boutique' where id = '00000000-0000-0000-0000-000000005405';
insert into driver_profiles (id, vehicle_type, is_online, verification_status) values
  ('00000000-0000-0000-0000-000000005403', 'moto', true, 'approved'), ('00000000-0000-0000-0000-000000005404', 'moto', true, 'approved');
insert into shops (id, owner_id, name, address, lat, lng, is_open) values
  ('00000000-0000-0000-0000-0000000054a1', '00000000-0000-0000-0000-000000005405', 'A', 'Blida', 36.47, 2.83, true);
insert into orders (id, customer_id, shop_id, status, subtotal_dzd, delivery_fee_dzd, total_dzd, shop_amount_dzd, driver_amount_dzd, platform_amount_dzd,
                    delivery_address, delivery_lat, delivery_lng)
values ('00000000-0000-0000-0000-0000000054c1', '00000000-0000-0000-0000-000000005401', '00000000-0000-0000-0000-0000000054a1', 'ready',
        500, 200, 700, 500, 200, 0, 'Cité', 36.48, 2.83);

-- Photo de la porte : dépôt
select pg_temp.login('00000000-0000-0000-0000-000000005401');
select lives_ok($$ insert into storage.objects (bucket_id, name) values ('door-photos', '00000000-0000-0000-0000-000000005401/11111111-1111-4111-8111-111111111111.jpg') $$, 'Le client dépose sa photo');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('door-photos', '00000000-0000-0000-0000-000000005402/11111111-1111-4111-8111-111111111111.jpg') $$, '42501', null, 'Pas dans le dossier d''un autre');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('door-photos', '00000000-0000-0000-0000-000000005401/x.jpg') $$, '42501', null, 'Nom de fichier imposé');
select lives_ok($$ insert into saved_addresses (label, address, lat, lng, landmark, photo_path)
  values ('Maison', 'Cité', 36.4, 2.8, 'Portail vert', '00000000-0000-0000-0000-000000005401/11111111-1111-4111-8111-111111111111.jpg') $$, 'Repère et photo sur une adresse');
select throws_ok($$ insert into saved_addresses (label, address, lat, lng, photo_path)
  values ('X', 'Cité', 36.4, 2.8, '00000000-0000-0000-0000-000000005402/11111111-1111-4111-8111-111111111111.jpg') $$, '23514', null, 'Pas la photo d''un autre');
select lives_ok($$ select set_order_place('00000000-0000-0000-0000-0000000054c1', ' Portail vert ', '00000000-0000-0000-0000-000000005401/11111111-1111-4111-8111-111111111111.jpg') $$, 'Le client les joint à sa commande');
select is((select landmark from order_places), 'Portail vert', 'Repère enregistré');
select throws_ok($$ select set_order_place('00000000-0000-0000-0000-0000000054c1', null, '00000000-0000-0000-0000-000000005401/22222222-1111-4111-8111-111111111111.jpg') $$, 'P0001', 'Photo introuvable, reprenez-la', 'La photo doit exister');

-- Qui les voit
select pg_temp.login('00000000-0000-0000-0000-000000005402');
select throws_ok($$ select set_order_place('00000000-0000-0000-0000-0000000054c1', 'x', null) $$, 'P0001', 'Commande introuvable', 'Un autre client n''y touche pas');
select is((select count(*)::int from order_places), 0, 'Un autre client ne les voit pas');
select is((select count(*)::int from storage.objects), 0, 'Ni la photo');
select pg_temp.login('00000000-0000-0000-0000-000000005405');
select is((select count(*)::int from order_places) + (select count(*)::int from storage.objects), 0, 'La boutique ne les voit pas');
select pg_temp.login('00000000-0000-0000-0000-000000005403');
select is((select count(*)::int from orders), 1, 'Le livreur voit la course ouverte');
select is((select count(*)::int from order_places) + (select count(*)::int from storage.objects), 0, 'Mais ni le repère ni la photo');
select lives_ok($$ select driver_accept_order('00000000-0000-0000-0000-0000000054c1') $$, 'Il prend la course');
select is((select count(*)::int from order_places) + (select count(*)::int from storage.objects), 2, 'Il les voit pendant sa course');
select pg_temp.login('00000000-0000-0000-0000-000000005404');
select is((select count(*)::int from order_places) + (select count(*)::int from storage.objects), 0, 'Pas un autre livreur');

-- Photo à la livraison
select pg_temp.login('00000000-0000-0000-0000-000000005403');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('delivery-photos', '00000000-0000-0000-0000-0000000054c1/livraison') $$, '42501', null, 'Pas avant la récupération');
select mark_picked_up('00000000-0000-0000-0000-0000000054c1');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('delivery-photos', '00000000-0000-0000-0000-0000000054c1/autre') $$, '42501', null, 'Un seul nom possible');
select lives_ok($$ insert into storage.objects (bucket_id, name) values ('delivery-photos', '00000000-0000-0000-0000-0000000054c1/livraison') $$, 'Le livreur photographie la remise');
reset role;
insert into delivery_codes (order_id, code) values ('00000000-0000-0000-0000-0000000054c1', '1234');
select pg_temp.login('00000000-0000-0000-0000-000000005403');
select is((confirm_delivery('00000000-0000-0000-0000-0000000054c1', '1234', 700) ->> 'ok')::boolean, true, 'Livrée avec le code');
select is((select delivery_photo_path from orders), '00000000-0000-0000-0000-0000000054c1/livraison', 'La commande garde la photo');
select is((select count(*)::int from order_places) + (select count(*)::int from storage.objects where bucket_id = 'door-photos'), 0, 'Course finie : plus de repère ni de porte');
update storage.objects set owner = null where bucket_id = 'delivery-photos';
select pg_temp.login('00000000-0000-0000-0000-000000005401');
select is((select count(*)::int from storage.objects where bucket_id = 'delivery-photos'), 1, 'Le client voit la photo');
select pg_temp.login('00000000-0000-0000-0000-000000005405');
select is((select count(*)::int from storage.objects), 0, 'Pas la boutique');

-- Lien de suivi d'un colis
select pg_temp.login('00000000-0000-0000-0000-000000005401');
select create_errand('Départ', 36.47, 2.83, 'Rue secrète', 36.49, 2.83, 'Un cadeau', 200, '0550000001', '0550000002');
create temp table l as select order_id, token from tracking_links;
grant select on l to anon, authenticated;
select matches((select token from l), '^[0-9a-f]{32}$', 'Un lien par colis, rien pour une commande de boutique');
select pg_temp.login('00000000-0000-0000-0000-000000005402');
select is((select count(*)::int from tracking_links), 0, 'Le lien est privé');
select throws_ok($$ select renew_tracking_link((select order_id from l)) $$, 'P0001', 'Commande introuvable', 'Un autre ne le change pas');
select pg_temp.visitor();
select is((select track_parcel(token) ->> 'status' from l), 'ready', 'Le destinataire suit sans compte');
select is(track_parcel('0'), null, 'Lien faux : rien');
select throws_ok($$ select * from tracking_links $$, '42501', null, 'Pas de lecture directe');

reset role;
update orders set driver_id = '00000000-0000-0000-0000-000000005403', status = 'assigned' where id = (select order_id from l);
insert into order_tracking (order_id, driver_id, lat, lng) values ((select order_id from l), '00000000-0000-0000-0000-000000005403', 36.47, 2.83);
select pg_temp.visitor();
select is((select track_parcel(token) -> 'position' from l), 'null'::jsonb, 'Pas de position avant la récupération');
reset role;
update orders set status = 'picked_up' where id = (select order_id from l);
select pg_temp.visitor();
select is((select track_parcel(token) ->> 'km_left' from l), '2.9', 'Puis la distance qui reste');
select ok((select track_parcel(token)::text !~ 'secr|055|cadeau|Départ|Belkacem|Mansouri|36\.49' from l), 'Ni adresse, ni téléphone, ni contenu, ni nom de famille');
reset role;
update orders set status = 'delivered', delivered_at = now() - interval '25 hours' where id = (select order_id from l);
select pg_temp.visitor();
select is((select track_parcel(token) from l), null, 'Le lien s''arrête 24 h après');

-- Ménage
reset role;
update storage.objects set created_at = now() - interval '91 days';
delete from saved_addresses;
select is((select count(*)::int from photos_to_purge()), 2, 'Photos inutiles à effacer');

select * from finish();
rollback;
