-- Tests pgTAP : la boutique accepte, prépare ou refuse ses commandes.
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
  ('00000000-0000-0000-0000-000000000301', 'client@test.dz'),
  ('00000000-0000-0000-0000-000000000302', 'boutique-a@test.dz'),
  ('00000000-0000-0000-0000-000000000303', 'boutique-b@test.dz');
update profiles set role = 'boutique'
  where id in ('00000000-0000-0000-0000-000000000302', '00000000-0000-0000-0000-000000000303');
insert into shops (id, owner_id, name, address, lat, lng, is_open) values
  ('00000000-0000-0000-0000-0000000003a1', '00000000-0000-0000-0000-000000000302', 'A', 'Alger', 36.75, 3.05, true),
  ('00000000-0000-0000-0000-0000000003a2', '00000000-0000-0000-0000-000000000303', 'B', 'Alger', 36.75, 3.05, true);
insert into orders (id, customer_id, shop_id, status, subtotal_dzd, delivery_fee_dzd, total_dzd,
                    shop_amount_dzd, driver_amount_dzd, platform_amount_dzd, delivery_address, delivery_lat, delivery_lng)
select id::uuid, '00000000-0000-0000-0000-000000000301', '00000000-0000-0000-0000-0000000003a1', 'pending',
       1000, 200, 1200, 1000, 200, 0, 'Bab Ezzouar', 36.72, 3.18
from (values ('00000000-0000-0000-0000-0000000003c1'), ('00000000-0000-0000-0000-0000000003c2')) v(id);

-- Une autre boutique et le client ne peuvent pas toucher la commande
select pg_temp.login('00000000-0000-0000-0000-000000000303');
select throws_ok($$ select shop_accept_order('00000000-0000-0000-0000-0000000003c1') $$,
  'P0001', 'Commande introuvable', 'Une autre boutique ne peut pas accepter la commande');
select pg_temp.login('00000000-0000-0000-0000-000000000301');
select throws_ok($$ select shop_accept_order('00000000-0000-0000-0000-0000000003c1') $$,
  'P0001', 'Commande introuvable', 'Le client ne peut pas accepter sa propre commande');
select throws_ok($$ update orders set status = 'accepted' where id = '00000000-0000-0000-0000-0000000003c1' $$,
  '42501', null, 'Aucune modification directe des commandes');
reset role;

-- Parcours normal
select pg_temp.login('00000000-0000-0000-0000-000000000302');
select throws_ok($$ select shop_mark_ready('00000000-0000-0000-0000-0000000003c1') $$,
  'P0001', 'Acceptez d''abord la commande', 'Pas de « prête » avant acceptation');
select is((select status::text from shop_accept_order('00000000-0000-0000-0000-0000000003c1')), 'accepted', 'La boutique accepte');
select throws_ok($$ select shop_accept_order('00000000-0000-0000-0000-0000000003c1') $$,
  'P0001', 'Cette commande ne peut plus être acceptée', 'Pas de double acceptation');
select is((select status::text from shop_mark_ready('00000000-0000-0000-0000-0000000003c1')), 'ready', 'La boutique marque prête');

-- Refus
select throws_ok($$ select shop_reject_order('00000000-0000-0000-0000-0000000003c2', '   ') $$,
  'P0001', 'Indiquez le motif du refus', 'Un refus sans motif est rejeté');
select results_eq(
  $$ select status::text, cancel_reason, cancelled_by::text from shop_reject_order('00000000-0000-0000-0000-0000000003c2', 'Rupture de lait') $$,
  $$ values ('cancelled', 'Rupture de lait', 'boutique') $$,
  'Le refus annule avec le motif et cancelled_by = boutique'
);
select throws_ok($$ select shop_accept_order('00000000-0000-0000-0000-0000000003c2') $$,
  'P0001', 'Cette commande ne peut plus être acceptée', 'Une commande refusée ne peut plus être acceptée');

select * from finish();
rollback;
