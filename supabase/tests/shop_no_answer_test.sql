-- Tests pgTAP : commande sans réponse de la boutique (0066).
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(8);

create function pg_temp.login(p_id uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000006601', 'client@test.dz'),
  ('00000000-0000-0000-0000-000000006602', 'boutique@test.dz');
update profiles set phone = '0550006601' where id = '00000000-0000-0000-0000-000000006601';
update profiles set role = 'boutique' where id = '00000000-0000-0000-0000-000000006602';
insert into shops (id, owner_id, name, address, lat, lng, is_open) values
  ('00000000-0000-0000-0000-0000000066a1', '00000000-0000-0000-0000-000000006602', 'A', 'Blida', 36.47, 2.83, true);
insert into products (id, shop_id, name, price_dzd) values
  ('00000000-0000-0000-0000-0000000066b1', '00000000-0000-0000-0000-0000000066a1', 'Lait', 100);

create temp table o (k text primary key, id uuid) on commit drop;
grant all on o to authenticated;
select pg_temp.login('00000000-0000-0000-0000-000000006601');
insert into o select k, (create_order('00000000-0000-0000-0000-0000000066a1',
  '[{"product_id":"00000000-0000-0000-0000-0000000066b1","quantity":1}]', 'Blida', 36.47, 2.84)).id
from unnest(array['recente', 'vieille', 'acceptee', 'repetee']) k;
select repeat_order((select id from o where k = 'repetee'), array[0,1,2,3,4,5,6], '09:00');
reset role;
update orders set created_at = now() - interval '29 minutes' where id = (select id from o where k = 'recente');
update orders set created_at = now() - interval '31 minutes' where id = (select id from o where k = 'vieille');
update orders set created_at = now() - interval '2 hours', status = 'accepted', accepted_at = now() where id = (select id from o where k = 'acceptee');
update orders set created_at = now() - interval '1 day' where id = (select id from o where k = 'repetee');
update recurring_orders set last_order_id = (select id from o where k = 'repetee'), next_run_at = now();

select private.process_order_timeouts();
select is((select status::text from orders where id = (select id from o where k = 'recente')), 'pending', 'À 29 min, elle attend encore');
select results_eq($$ select status::text, cancel_reason from orders where id = (select id from o where k = 'vieille') $$,
  $$ values ('cancelled', 'La boutique n''a pas répondu à temps') $$, 'À 31 min, elle est annulée');
select is((select status::text from orders where id = (select id from o where k = 'acceptee')), 'accepted', 'Acceptée : jamais touchée');
select is((select count(*)::int from order_timeout_events where kind = 'no_answer'), 2, 'Une notification par commande annulée');
select private.process_order_timeouts();
select is((select count(*)::int from order_timeout_events where kind = 'no_answer'), 2, 'Une seule fois');

select pg_temp.login('00000000-0000-0000-0000-000000006602');
select throws_ok($$ select shop_accept_order((select id from o where k = 'vieille')) $$, 'P0001', null, 'Trop tard pour l''accepter');

-- Une commande répétée sans réponse ne bloque pas la suivante
reset role;
select private.run_recurring_orders();
select is((select last_error from recurring_orders), null, 'La commande répétée suivante part');
select isnt((select last_order_id from recurring_orders), (select id from o where k = 'repetee'), 'C''est une nouvelle commande');

select * from finish();
rollback;
