-- Tests pgTAP : caisse du livreur (0035).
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

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000d01', 'client@test.dz'),
  ('00000000-0000-0000-0000-000000000d02', 'boutique@test.dz'),
  ('00000000-0000-0000-0000-000000000d03', 'livreur@test.dz'),
  ('00000000-0000-0000-0000-000000000d04', 'admin@test.dz'),
  ('00000000-0000-0000-0000-000000000d05', 'boutique2@test.dz');
update profiles set role = 'boutique' where id in ('00000000-0000-0000-0000-000000000d02', '00000000-0000-0000-0000-000000000d05');
update profiles set role = 'livreur' where id = '00000000-0000-0000-0000-000000000d03';
update profiles set role = 'admin' where id = '00000000-0000-0000-0000-000000000d04';
insert into driver_profiles (id, vehicle_type, verification_status) values ('00000000-0000-0000-0000-000000000d03', 'moto', 'approved');
insert into shops (id, owner_id, name, address, lat, lng) values
  ('00000000-0000-0000-0000-000000000da1', '00000000-0000-0000-0000-000000000d02', 'A', 'Blida', 36.47, 2.83),
  ('00000000-0000-0000-0000-000000000da2', '00000000-0000-0000-0000-000000000d05', 'B', 'Blida', 36.47, 2.83);
insert into orders (id, customer_id, shop_id, driver_id, status, subtotal_dzd, delivery_fee_dzd, total_dzd,
  shop_amount_dzd, driver_amount_dzd, platform_amount_dzd, delivery_address, delivery_lat, delivery_lng, delivered_at)
select id::uuid, '00000000-0000-0000-0000-000000000d01', shop::uuid, '00000000-0000-0000-0000-000000000d03', st::order_status,
  amount, 200, amount + 200, amount, 200, 0, 'Blida', 36.47, 2.83, case when st = 'delivered' then now() end
from (values
  ('00000000-0000-0000-0000-000000000dc1', '00000000-0000-0000-0000-000000000da1', 'delivered', 1000),
  ('00000000-0000-0000-0000-000000000dc2', '00000000-0000-0000-0000-000000000da1', 'delivered', 500),
  ('00000000-0000-0000-0000-000000000dc3', '00000000-0000-0000-0000-000000000da2', 'delivered', 700),
  ('00000000-0000-0000-0000-000000000dc4', '00000000-0000-0000-0000-000000000da1', 'picked_up', 900)
) v(id, shop, st, amount);

select pg_temp.login('00000000-0000-0000-0000-000000000d03');
select throws_ok($$ select confirm_shop_payment(array['00000000-0000-0000-0000-000000000dc1']::uuid[]) $$,
  'P0001', 'Cet argent est déjà confirmé', 'Le livreur ne confirme pas lui-même');
select throws_ok($$ update orders set shop_paid_at = now() where id = '00000000-0000-0000-0000-000000000dc1' $$,
  '42501', null, 'Pas d''écriture directe');

select pg_temp.login('00000000-0000-0000-0000-000000000d05');
select throws_ok($$ select confirm_shop_payment(array['00000000-0000-0000-0000-000000000dc1']::uuid[]) $$,
  'P0001', 'Cet argent est déjà confirmé', 'Une autre boutique non plus');

select pg_temp.login('00000000-0000-0000-0000-000000000d02');
select is(confirm_shop_payment(array['00000000-0000-0000-0000-000000000dc1', '00000000-0000-0000-0000-000000000dc2',
  '00000000-0000-0000-0000-000000000dc3', '00000000-0000-0000-0000-000000000dc4']::uuid[]), 1500,
  'La boutique confirme ses commandes livrées, et seulement elles');
select throws_ok($$ select confirm_shop_payment(array['00000000-0000-0000-0000-000000000dc1']::uuid[]) $$,
  'P0001', 'Cet argent est déjà confirmé', 'Pas deux fois');
reset role;
select is((select count(*)::int from orders where shop_paid_at is not null), 2, 'Course en cours et autre boutique intactes');
select is((select shop_paid_by from orders where id = '00000000-0000-0000-0000-000000000dc1'),
  '00000000-0000-0000-0000-000000000d02'::uuid, 'On sait qui a confirmé');

update orders set status = 'failed' where id = '00000000-0000-0000-0000-000000000dc4';
select pg_temp.login('00000000-0000-0000-0000-000000000d03');
select throws_ok($$ select delete_my_account() $$, 'P0001', 'Remettez d''abord aux boutiques l''argent de vos courses',
  'Pas de suppression avec de l''argent à remettre');
select pg_temp.login('00000000-0000-0000-0000-000000000d04');
select is(confirm_shop_payment(array['00000000-0000-0000-0000-000000000dc3']::uuid[]), 700, 'L''admin confirme à la place de la boutique');
select pg_temp.login('00000000-0000-0000-0000-000000000d03');
select lives_ok($$ select delete_my_account() $$, 'Tout remis : suppression possible');

select * from finish();
rollback;
