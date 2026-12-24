-- Tests pgTAP : deux courses sur le même trajet (0058).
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

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000005801', 'client@test.dz'),
  ('00000000-0000-0000-0000-000000005802', 'boutique@test.dz'),
  ('00000000-0000-0000-0000-000000005803', 'livreur@test.dz');
update profiles set role = 'boutique' where id = '00000000-0000-0000-0000-000000005802';
update profiles set role = 'livreur' where id = '00000000-0000-0000-0000-000000005803';
insert into driver_profiles (id, vehicle_type, is_online, verification_status, current_lat, current_lng, last_seen_at) values
  ('00000000-0000-0000-0000-000000005803', 'moto', true, 'approved', 36.47, 2.83, now());
insert into shops (id, owner_id, name, address, lat, lng, is_open) values
  ('00000000-0000-0000-0000-0000000058a1', '00000000-0000-0000-0000-000000005802', 'A', 'Blida', 36.47, 2.83, true);
update profiles set phone = '0550000058' where id = '00000000-0000-0000-0000-000000005801';
-- c1 : 5 km au nord ; c2 : un peu avant, même route ; c3 : au sud ; c4 : comme c1 ; c5 : avec achats
insert into orders (id, customer_id, shop_id, status, subtotal_dzd, delivery_fee_dzd, total_dzd, shop_amount_dzd, driver_amount_dzd, platform_amount_dzd,
                    delivery_address, delivery_lat, delivery_lng, ready_at)
select id::uuid, '00000000-0000-0000-0000-000000005801', '00000000-0000-0000-0000-0000000058a1', 'ready', 500, 200, 700, 500, 200, 0, 'Cité', lat, 2.83, now() - interval '1 minute'
from (values ('00000000-0000-0000-0000-0000000058c1', 36.515), ('00000000-0000-0000-0000-0000000058c2', 36.50),
             ('00000000-0000-0000-0000-0000000058c3', 36.43), ('00000000-0000-0000-0000-0000000058c4', 36.515)) v(id, lat);
insert into orders (id, customer_id, kind, status, subtotal_dzd, delivery_fee_dzd, total_dzd, shop_amount_dzd, driver_amount_dzd, platform_amount_dzd,
                    pickup_address, pickup_lat, pickup_lng, item_description, purchase_budget_dzd, delivery_address, delivery_lat, delivery_lng, ready_at)
values ('00000000-0000-0000-0000-0000000058c5', '00000000-0000-0000-0000-000000005801', 'errand', 'ready', 0, 200, 200, 0, 200, 0, 'Marché', 36.47, 2.83, 'Tomates', 1000, 'Cité', 36.51, 2.83, now());

select pg_temp.login('00000000-0000-0000-0000-000000005803');
select is((select count(*)::int from my_second_courses()), 0, 'Sans course en cours, rien à ajouter');
select lives_ok($$ select driver_accept_order('00000000-0000-0000-0000-0000000058c1') $$, 'Première course');
select set_eq($$ select order_id from my_second_courses() $$,
  $$ values ('00000000-0000-0000-0000-0000000058c2'::uuid), ('00000000-0000-0000-0000-0000000058c4') $$, 'Seules celles du même trajet, sans achats');
select ok((select extra_km < 0.1 from my_second_courses() where order_id = '00000000-0000-0000-0000-0000000058c2'), 'Sur la route : aucun détour');
select throws_ok($$ select driver_accept_order('00000000-0000-0000-0000-0000000058c3') $$, 'P0001', 'Terminez d''abord votre course en cours', 'Pas à l''opposé');
select throws_ok($$ select driver_accept_order('00000000-0000-0000-0000-0000000058c5') $$, 'P0001', 'Terminez d''abord votre course en cours', 'Pas avec achats');
select throws_ok($$ select driver_counter_offer('00000000-0000-0000-0000-0000000058c3', 300) $$, 'P0001', 'Terminez d''abord votre course en cours', 'Ni contre-offre à l''opposé');
select lives_ok($$ select driver_counter_offer('00000000-0000-0000-0000-0000000058c4', 300) $$, 'Contre-offre sur le trajet');
select is((select shared_course from orders where id = '00000000-0000-0000-0000-0000000058c1'), false, 'Une seule course');
select lives_ok($$ select driver_accept_order('00000000-0000-0000-0000-0000000058c2') $$, 'Deuxième course');
select is((select count(*)::int from orders where shared_course), 2, 'Les deux clients le savent');
select throws_ok($$ select driver_accept_order('00000000-0000-0000-0000-0000000058c4') $$, 'P0001', 'Terminez d''abord votre course en cours', 'Jamais trois');
select is((select count(*)::int from my_second_courses()), 0, 'Plus rien à ajouter');

-- Le client accepte la contre-offre trop tard
select pg_temp.login('00000000-0000-0000-0000-000000005801');
select throws_ok($$ select customer_accept_counter_offer((select id from fee_counter_offers)) $$, 'P0001', 'Ce livreur n''est plus disponible', 'Le client a un message clair');

-- Position partagée
select pg_temp.login('00000000-0000-0000-0000-000000005803');
insert into order_tracking (order_id, driver_id, lat, lng) values ('00000000-0000-0000-0000-0000000058c1', '00000000-0000-0000-0000-000000005803', 36.48, 2.83);
select is((select lat from order_tracking where order_id = '00000000-0000-0000-0000-0000000058c2'), 36.48::double precision, 'Les deux clients voient le livreur');
update order_tracking set lat = 36.49 where order_id = '00000000-0000-0000-0000-0000000058c2';
select is((select lat from order_tracking where order_id = '00000000-0000-0000-0000-0000000058c1'), 36.49::double precision, 'Dans les deux sens');

-- Rendre l'une ne touche pas l'autre
select lives_ok($$ select driver_release_order('00000000-0000-0000-0000-0000000058c2') $$, 'Il rend la deuxième');
select is((select count(*)::int from orders where driver_id = auth.uid()), 1, 'Il garde la première');
reset role;
select is((select count(*)::int from orders where shared_course), 0, 'Plus de trajet partagé');

-- Une deuxième course reste interdite sur sa propre commande, même par un autre compte au même numéro (0064)
update profiles set phone = '0550000058' where id = '00000000-0000-0000-0000-000000005803';
select pg_temp.login('00000000-0000-0000-0000-000000005803');
select is((select count(*)::int from my_second_courses()), 0, 'Sa propre commande n''est pas proposée');
select throws_ok($$ select driver_accept_order('00000000-0000-0000-0000-0000000058c2') $$, 'P0001', 'Vous ne pouvez pas livrer votre propre commande', 'Ni acceptée');
reset role;
update profiles set phone = null where id = '00000000-0000-0000-0000-000000005803';
select is((select count(*)::int from pg_trigger where tgrelid = 'public.orders'::regclass and tgfoid = 'private.guard_driver_assignment()'::regprocedure), 1, 'Le contrôle de 0064 est toujours actif');

-- Position ancienne et commande déjà récupérée : impossible de juger
select pg_temp.login('00000000-0000-0000-0000-000000005803');
select mark_picked_up('00000000-0000-0000-0000-0000000058c1');
select is((select count(*)::int from my_second_courses()), 2, 'Encore près de la boutique : possible');
reset role;
update driver_profiles set last_seen_at = now() - interval '1 hour' where id = '00000000-0000-0000-0000-000000005803';
select pg_temp.login('00000000-0000-0000-0000-000000005803');
select is((select count(*)::int from my_second_courses()), 0, 'Position inconnue en livraison : non');

select * from finish();
rollback;
