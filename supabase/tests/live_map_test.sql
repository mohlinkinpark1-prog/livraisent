-- Tests pgTAP : numéro du livreur (0044) et zones demandées (0045).
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(10);

create function pg_temp.login(p_id uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;

insert into auth.users (id, email, is_anonymous, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000000044' || n)::uuid, 'm' || n || '@test.dz', false, json_build_object('full_name', 'M' || n, 'phone', '05551144' || n)::jsonb
from unnest(array['01', '02', '03', '04', '05']) n;
update profiles set role = 'livreur' where id = '00000000-0000-0000-0000-000000004404';
insert into driver_profiles (id, vehicle_type, is_active, is_online, verification_status)
values ('00000000-0000-0000-0000-000000004404', 'moto', true, true, 'approved');

set session_replication_role = replica;
insert into orders (id, customer_id, driver_id, status, kind, subtotal_dzd, delivery_fee_dzd, total_dzd, shop_amount_dzd, driver_amount_dzd, platform_amount_dzd, pickup_address, pickup_lat, pickup_lng, delivery_address, delivery_lat, delivery_lng, item_description, needs_confirmation) values
  ('00000000-0000-0000-0000-0000000044a1', '00000000-0000-0000-0000-000000004401', '00000000-0000-0000-0000-000000004404', 'picked_up', 'errand', 0, 200, 200, 0, 200, 0, 'A', 36.4712, 2.8311, 'B', 36.5, 2.9, 'Clés', false),
  ('00000000-0000-0000-0000-0000000044a2', '00000000-0000-0000-0000-000000004402', '00000000-0000-0000-0000-000000004404', 'assigned', 'errand', 0, 200, 200, 0, 200, 0, 'A', 36.4691, 2.8289, 'B', 36.5, 2.9, 'Clés', true),
  ('00000000-0000-0000-0000-0000000044a3', '00000000-0000-0000-0000-000000004402', '00000000-0000-0000-0000-000000004404', 'delivered', 'errand', 0, 200, 200, 0, 200, 0, 'A', 36.4691, 2.8289, 'B', 36.5, 2.9, 'Clés', false),
  -- un autre quartier : deux clients seulement
  ('00000000-0000-0000-0000-0000000044a4', '00000000-0000-0000-0000-000000004401', null, 'ready', 'errand', 0, 200, 200, 0, 200, 0, 'A', 36.6, 2.8, 'B', 36.5, 2.9, 'Clés', false),
  ('00000000-0000-0000-0000-0000000044a5', '00000000-0000-0000-0000-000000004402', null, 'ready', 'errand', 0, 200, 200, 0, 200, 0, 'A', 36.6, 2.8, 'B', 36.5, 2.9, 'Clés', false),
  ('00000000-0000-0000-0000-0000000044a6', '00000000-0000-0000-0000-000000004402', null, 'ready', 'errand', 0, 200, 200, 0, 200, 0, 'A', 36.6, 2.8, 'B', 36.5, 2.9, 'Clés', false);
set session_replication_role = origin;

select pg_temp.login('00000000-0000-0000-0000-000000004401');
select is(get_course_driver_phone('00000000-0000-0000-0000-0000000044a1'), '0555114404', 'Le client voit le numéro pendant la course');
select is(get_course_driver_phone('00000000-0000-0000-0000-0000000044a2'), null, 'Pas celui de la course d''un autre');
select is((select count(*)::int from get_demand_zones()), 0, 'Un client ne voit pas les zones');

select pg_temp.login('00000000-0000-0000-0000-000000004402');
select is(get_course_driver_phone('00000000-0000-0000-0000-0000000044a2'), null, 'Rien tant que la commande n''est pas confirmée');
select is(get_course_driver_phone('00000000-0000-0000-0000-0000000044a3'), null, 'Plus rien une fois livré');

select pg_temp.login('00000000-0000-0000-0000-000000004404');
select is((select count(*)::int from get_demand_zones()), 0, 'Moins de 3 clients : aucune zone');

select set_config('role', 'postgres', true);
set session_replication_role = replica;
insert into orders (customer_id, status, kind, subtotal_dzd, delivery_fee_dzd, total_dzd, shop_amount_dzd, driver_amount_dzd, platform_amount_dzd, pickup_address, pickup_lat, pickup_lng, delivery_address, delivery_lat, delivery_lng, item_description, needs_confirmation)
values ('00000000-0000-0000-0000-000000004403', 'ready', 'errand', 0, 200, 200, 0, 200, 0, 'A', 36.4688, 2.8302, 'B', 36.5, 2.9, 'Clés', false);
set session_replication_role = origin;

select pg_temp.login('00000000-0000-0000-0000-000000004404');
select results_eq($$ select lat, lng, orders from get_demand_zones() $$, $$ values (36.47::double precision, 2.83::double precision, 3) $$, 'Trois clients : une zone arrondie, sans la commande non confirmée');
select is((select count(*)::int from get_demand_zones() where lat = 36.6), 0, 'Le quartier à deux clients reste caché');

select set_config('role', 'anon', true);
select throws_ok($$ select * from get_demand_zones() $$, '42501', null, 'Un visiteur n''a pas accès aux zones');
select throws_ok($$ select get_course_driver_phone('00000000-0000-0000-0000-0000000044a1') $$, '42501', null, 'Ni aux numéros');

select * from finish();
rollback;
