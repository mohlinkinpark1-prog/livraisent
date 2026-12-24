-- Données de test des parcours (e2e) : 9 comptes, 3 boutiques, 12 produits, 7 commandes.
insert into auth.users (id, email, raw_user_meta_data) values
 ('00000000-0000-4000-8000-00000000c001','client@test.dz','{"full_name":"Amine Belkacem","phone":"0550112233","role":"client"}'),
 ('00000000-0000-4000-8000-00000000b001','boutique@test.dz','{"full_name":"Yacine Haddad","phone":"0661223344","role":"boutique"}'),
 ('00000000-0000-4000-8000-00000000b002','boutique2@test.dz','{"full_name":"Nadia Ferhat","phone":"0662334455","role":"boutique"}'),
 ('00000000-0000-4000-8000-00000000b003','boutique3@test.dz','{"full_name":"Sofiane Ait","phone":"0663445566","role":"boutique"}'),
 ('00000000-0000-4000-8000-00000000d001','livreur@test.dz','{"full_name":"Karim Mansouri","phone":"0770556677","role":"livreur"}'),
 ('00000000-0000-4000-8000-00000000a001','admin@test.dz','{"full_name":"Admin Wassalli","phone":"0550000000","role":"admin"}');

insert into auth.users (id, email, is_anonymous, raw_user_meta_data) values
 ('00000000-0000-4000-8000-00000000c003','asupprimer@test.dz',false,'{"full_name":"Client à supprimer","phone":"0559998877"}'),
 ('00000000-0000-4000-8000-00000000c002',null,true,'{"full_name":"Lina","phone":"0555667788"}'),
 ('00000000-0000-4000-8000-00000000d002','livreur2@test.dz',false,'{"full_name":"Samir Ziani","phone":"0771889900","role":"livreur"}');

set session_replication_role = replica;
update profiles set role='boutique' where id::text like '%b00%';
update profiles set role='livreur' where id::text like '%d001';
update profiles set role='admin' where id::text like '%a001';
insert into shops (id, owner_id, name, description, address, lat, lng, phone, is_open, is_active, opening_hours) values
 ('11111111-0000-4000-8000-000000000001','00000000-0000-4000-8000-00000000b001','Supérette El Baraka','Épicerie, produits laitiers et boissons fraîches','12 rue Larbi Ben M''hidi, Blida',36.47,2.83,'0661223344',true,true,null),
 ('11111111-0000-4000-8000-000000000002','00000000-0000-4000-8000-00000000b002','Boulangerie Ennour','Pain chaud, viennoiseries et gâteaux traditionnels','Cité 1000 logements, Blida',36.48,2.82,'0662334455',true,true,null),
 ('11111111-0000-4000-8000-000000000003','00000000-0000-4000-8000-00000000b003','Phone Store Blida','Accessoires téléphone, câbles, chargeurs et réparation','Boulevard du 1er Novembre, Blida',36.475,2.835,'0663445566',true,true,null);
insert into products (shop_id, name, description, price_dzd, is_available, promo_price_dzd, promo_ends_at) values
 ('11111111-0000-4000-8000-000000000001','Huile Elio 5 L',null,1150,true,990,now()+interval '3 days'),
 ('11111111-0000-4000-8000-000000000001','Lait Candia 1 L','Lait UHT demi-écrémé',110,true,null,null),
 ('11111111-0000-4000-8000-000000000001','Café Bonal 250 g',null,260,true,null,null),
 ('11111111-0000-4000-8000-000000000001','Semoule Mama 1 kg',null,130,true,null,null),
 ('11111111-0000-4000-8000-000000000001','Jus Ramy 1 L orange','Pur jus, sans sucre ajouté',150,true,120,null),
 ('11111111-0000-4000-8000-000000000001','Eau Ifri 1,5 L',null,40,false,null,null),
 ('11111111-0000-4000-8000-000000000002','Baguette tradition',null,15,true,null,null),
 ('11111111-0000-4000-8000-000000000002','Croissant au beurre',null,40,true,null,null),
 ('11111111-0000-4000-8000-000000000002','Makrout aux dattes (x6)','Fait maison chaque matin',300,true,250,now()+interval '1 day'),
 ('11111111-0000-4000-8000-000000000003','Câble USB-C 1 m',null,600,true,null,null),
 ('11111111-0000-4000-8000-000000000003','Chargeur rapide 20 W','Compatible iPhone et Android',1800,true,1500,null),
 ('11111111-0000-4000-8000-000000000003','Verre trempé Redmi Note 12',null,500,true,null,null);
insert into driver_profiles (id, vehicle_type, is_active, is_online, current_lat, current_lng, last_seen_at, verification_status, plate_number, verified_at) values
 ('00000000-0000-4000-8000-00000000d001','moto',true,true,36.472,2.831,now(),'approved','12345-116-09',now());
insert into orders (id, customer_id, shop_id, driver_id, status, subtotal_dzd, delivery_fee_dzd, total_dzd, shop_amount_dzd, driver_amount_dzd, platform_amount_dzd, delivery_address, delivery_lat, delivery_lng, notes, created_at, accepted_at, ready_at, assigned_at, picked_up_at, delivered_at, kind) values
 ('22222222-0000-4000-8000-000000000001','00000000-0000-4000-8000-00000000c001','11111111-0000-4000-8000-000000000001','00000000-0000-4000-8000-00000000d001','picked_up',1370,200,1570,1370,180,20,'Résidence Les Oliviers, bât. B, Blida',36.469,2.828,'Sonner 2 fois',now()-interval '25 minutes',now()-interval '22 minutes',now()-interval '15 minutes',now()-interval '14 minutes',now()-interval '6 minutes',null,'shop'),
 ('22222222-0000-4000-8000-000000000002','00000000-0000-4000-8000-00000000c001','11111111-0000-4000-8000-000000000002',null,'pending',355,150,505,355,135,15,'Cité Ben Boulaid, Blida',36.471,2.826,null,now()-interval '2 minutes',null,null,null,null,null,'shop'),
 ('22222222-0000-4000-8000-000000000003','00000000-0000-4000-8000-00000000c001','11111111-0000-4000-8000-000000000003','00000000-0000-4000-8000-00000000d001','delivered',2400,200,2600,2400,180,20,'Résidence Les Oliviers, bât. B, Blida',36.469,2.828,null,now()-interval '1 day',now()-interval '1 day',now()-interval '1 day',now()-interval '1 day',now()-interval '1 day',now()-interval '23 hours','shop'),
 ('22222222-0000-4000-8000-000000000004','00000000-0000-4000-8000-00000000c001','11111111-0000-4000-8000-000000000001',null,'accepted',520,150,670,520,135,15,'Rue des Martyrs, Blida',36.473,2.829,null,now()-interval '8 minutes',now()-interval '6 minutes',null,null,null,null,'shop'),
 ('22222222-0000-4000-8000-000000000005','00000000-0000-4000-8000-00000000c001','11111111-0000-4000-8000-000000000003',null,'pending',600,150,750,600,135,15,'Rue des Martyrs, Blida',36.473,2.829,null,now()-interval '1 minute',null,null,null,null,null,'shop'),
 ('22222222-0000-4000-8000-000000000006','00000000-0000-4000-8000-00000000c001','11111111-0000-4000-8000-000000000003',null,'ready',600,150,750,600,135,15,'Rue des Martyrs, Blida',36.473,2.829,null,now()-interval '9 minutes',now()-interval '8 minutes',now()-interval '1 minute',null,null,null,'shop');
insert into order_items (order_id, product_id, product_name, unit_price_dzd, quantity)
 select '22222222-0000-4000-8000-000000000001', id, name, coalesce(promo_price_dzd, price_dzd), 1 from products where name in ('Huile Elio 5 L','Lait Candia 1 L','Café Bonal 250 g');
insert into order_items (order_id, product_id, product_name, unit_price_dzd, quantity)
 select '22222222-0000-4000-8000-000000000002', id, name, price_dzd, 3 from products where name in ('Baguette tradition');
insert into order_items (order_id, product_id, product_name, unit_price_dzd, quantity)
 select '22222222-0000-4000-8000-000000000002', id, name, 250, 1 from products where name like 'Makrout%';
insert into order_items (order_id, product_id, product_name, unit_price_dzd, quantity)
 select '22222222-0000-4000-8000-000000000003', id, name, price_dzd, 1 from products where name in ('Câble USB-C 1 m','Chargeur rapide 20 W');
insert into order_items (order_id, product_id, product_name, unit_price_dzd, quantity)
 select '22222222-0000-4000-8000-000000000004', id, name, price_dzd, 4 from products where name in ('Semoule Mama 1 kg');
insert into order_items (order_id, product_id, product_name, unit_price_dzd, quantity)
 select o, id, name, price_dzd, 1 from products, unnest(array['22222222-0000-4000-8000-000000000005','22222222-0000-4000-8000-000000000006']::uuid[]) o where name = 'Câble USB-C 1 m';
insert into order_tracking (order_id, driver_id, lat, lng, accuracy_m) values ('22222222-0000-4000-8000-000000000001','00000000-0000-4000-8000-00000000d001',36.4705,2.8295,12);
insert into order_messages (order_id, sender_id, body, created_at) values
 ('22222222-0000-4000-8000-000000000001','00000000-0000-4000-8000-00000000d001','Je suis en route, j''arrive dans 5 minutes',now()-interval '5 minutes'),
 ('22222222-0000-4000-8000-000000000001','00000000-0000-4000-8000-00000000c001','Merci, je descends',now()-interval '4 minutes');
insert into ratings (order_id, rater_id, ratee_id, rater_role, stars, comment) values ('22222222-0000-4000-8000-000000000003','00000000-0000-4000-8000-00000000c001','00000000-0000-4000-8000-00000000d001','client',5,'Très rapide');
insert into reports (reporter_id, order_id, category, message) values ('00000000-0000-4000-8000-00000000c001','22222222-0000-4000-8000-000000000003','autre','Le chargeur ne charge pas en rapide');
-- invité, pas encore confirmé par WhatsApp : une course avec achats, prise par le 2e livreur
update profiles set role='livreur' where id::text like '%d002';
insert into driver_profiles (id, vehicle_type, is_active, is_online, current_lat, current_lng, last_seen_at, verification_status) values
 ('00000000-0000-4000-8000-00000000d002','moto',true,true,36.473,2.83,now(),'approved');
insert into orders (id, customer_id, driver_id, status, kind, subtotal_dzd, delivery_fee_dzd, total_dzd, shop_amount_dzd, driver_amount_dzd, platform_amount_dzd, pickup_address, pickup_lat, pickup_lng, delivery_address, delivery_lat, delivery_lng, item_description, purchase_budget_dzd, needs_confirmation, created_at, ready_at, assigned_at) values
 ('22222222-0000-4000-8000-000000000007','00000000-0000-4000-8000-00000000c002','00000000-0000-4000-8000-00000000d002','assigned','errand',0,300,300,0,300,0,'Marché couvert, Blida',36.47,2.83,'Cité Ben Boulaid, Blida',36.471,2.826,'2 kg de tomates, 1 kg d''oignons',1500,true,now()-interval '5 minutes',now()-interval '5 minutes',now()-interval '3 minutes');
-- types de boutiques (pastilles de l'accueil)
update shops set category = 'epicerie' where name = 'Supérette El Baraka';
update shops set category = 'boulangerie' where name = 'Boulangerie Ennour';
update shops set category = 'telephonie' where name = 'Phone Store Blida';
-- points : essai en cours, sauf Phone Store (essai fini, sans point)
insert into points_accounts (user_id, balance, trial_ends_at) values
 ('00000000-0000-4000-8000-00000000b001', 0, now() + interval '30 days'),
 ('00000000-0000-4000-8000-00000000b002', 0, now() + interval '5 days'),
 ('00000000-0000-4000-8000-00000000b003', 0, now() - interval '1 day'),
 ('00000000-0000-4000-8000-00000000d001', 0, now() + interval '20 days');
-- questions reçues sur WhatsApp
insert into whatsapp_messages (id, phone, name, body, sent_at) values
 ('wamid.e2e1','213555112233','Amina','السلام عليكم، هل توصلون إلى المدية؟',now()-interval '10 minutes'),
 ('wamid.e2e2','213555112233','Amina','C''est pour demain matin',now()-interval '9 minutes');
-- un colis en route, porté par un 3e livreur : lien de suivi, repère, photos, deuxième course sur le trajet
insert into auth.users (id, email, is_anonymous, raw_user_meta_data) values
 ('00000000-0000-4000-8000-00000000d003','livreur3@test.dz',false,'{"full_name":"Farid Meziane","phone":"0772334455","role":"livreur"}');
insert into profiles (id, full_name, phone, role) values ('00000000-0000-4000-8000-00000000d003','Farid Meziane','0772334455','livreur')
 on conflict (id) do update set full_name = excluded.full_name, phone = excluded.phone, role = 'livreur';
insert into driver_profiles (id, vehicle_type, is_active, is_online, current_lat, current_lng, last_seen_at, verification_status) values
 ('00000000-0000-4000-8000-00000000d003','voiture',true,true,36.4775,2.8375,now(),'approved');
insert into points_accounts (user_id, balance, trial_ends_at) values ('00000000-0000-4000-8000-00000000d003', 0, now() + interval '20 days');
insert into orders (id, customer_id, driver_id, status, kind, subtotal_dzd, delivery_fee_dzd, total_dzd, shop_amount_dzd, driver_amount_dzd, platform_amount_dzd, pickup_address, pickup_lat, pickup_lng, delivery_address, delivery_lat, delivery_lng, item_description, recipient_phone, created_at, ready_at, assigned_at, picked_up_at) values
 ('22222222-0000-4000-8000-000000000008','00000000-0000-4000-8000-00000000c001','00000000-0000-4000-8000-00000000d003','picked_up','errand',0,250,250,0,250,0,'Rue Tiar, Blida',36.478,2.838,'Cité Khazrouna, Blida',36.471,2.827,'Un carton de livres','0556778899',now()-interval '20 minutes',now()-interval '20 minutes',now()-interval '15 minutes',now()-interval '5 minutes');
insert into order_tracking (order_id, driver_id, lat, lng, accuracy_m) values ('22222222-0000-4000-8000-000000000008','00000000-0000-4000-8000-00000000d003',36.4775,2.8375,12);
insert into delivery_codes (order_id, code) values ('22222222-0000-4000-8000-000000000008','4821') on conflict (order_id) do update set code = excluded.code;
insert into tracking_links (order_id, token) values ('22222222-0000-4000-8000-000000000008','0123456789abcdef0123456789abcdef');
