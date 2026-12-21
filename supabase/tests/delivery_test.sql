-- Tests pgTAP : récupération, livraison avec code, limite d'essais.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(13);

create function pg_temp.login(p_id uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000601', 'client@test.dz'),
  ('00000000-0000-0000-0000-000000000602', 'boutique@test.dz'),
  ('00000000-0000-0000-0000-000000000603', 'livreur@test.dz'),
  ('00000000-0000-0000-0000-000000000604', 'autre-livreur@test.dz');
update profiles set role = 'boutique' where id = '00000000-0000-0000-0000-000000000602';
update profiles set role = 'livreur'
  where id in ('00000000-0000-0000-0000-000000000603', '00000000-0000-0000-0000-000000000604');
insert into driver_profiles (id, vehicle_type, is_online) values
  ('00000000-0000-0000-0000-000000000603', 'moto', true),
  ('00000000-0000-0000-0000-000000000604', 'moto', true);
-- Comptes livreurs déjà vérifiés (voir driver_verification_test.sql)
update driver_profiles set verification_status = 'approved';
insert into shops (id, owner_id, name, address, lat, lng, is_open) values
  ('00000000-0000-0000-0000-0000000006a1', '00000000-0000-0000-0000-000000000602', 'A', 'Alger', 36.75, 3.05, true);
insert into orders (id, customer_id, shop_id, driver_id, status, subtotal_dzd, delivery_fee_dzd, total_dzd,
                    shop_amount_dzd, driver_amount_dzd, platform_amount_dzd, delivery_address, delivery_lat, delivery_lng)
select id::uuid, '00000000-0000-0000-0000-000000000601', '00000000-0000-0000-0000-0000000006a1',
       '00000000-0000-0000-0000-000000000603', 'assigned', 1000, 200, 1200, 1000, 200, 0, 'Bab Ezzouar', 36.72, 3.18
from (values ('00000000-0000-0000-0000-0000000006c1'), ('00000000-0000-0000-0000-0000000006c2')) v(id);
insert into delivery_codes (order_id, code) values
  ('00000000-0000-0000-0000-0000000006c1', '1234'),
  ('00000000-0000-0000-0000-0000000006c2', '5678');

select pg_temp.login('00000000-0000-0000-0000-000000000604');
select throws_ok($$ select mark_picked_up('00000000-0000-0000-0000-0000000006c1') $$,
  'P0001', 'Course introuvable', 'Un autre livreur ne peut pas toucher la course');

select pg_temp.login('00000000-0000-0000-0000-000000000603');
select is((select count(*)::int from delivery_codes), 0, 'Le livreur ne peut pas lire les codes de livraison');
select throws_ok($$ select confirm_delivery('00000000-0000-0000-0000-0000000006c1', '1234', 1200) $$,
  'P0001', 'Confirmez d''abord la récupération de la commande', 'Pas de livraison avant la récupération');
select lives_ok($$
  insert into order_tracking (order_id, driver_id, lat, lng)
  values ('00000000-0000-0000-0000-0000000006c1', '00000000-0000-0000-0000-000000000603', 36.74, 3.06)
  on conflict (order_id) do update set lat = excluded.lat, lng = excluded.lng, updated_at = now()
$$, 'Le livreur assigné envoie sa position');
select is((select status::text from mark_picked_up('00000000-0000-0000-0000-0000000006c1')), 'picked_up', 'Récupérée');
select throws_ok($$ select mark_picked_up('00000000-0000-0000-0000-0000000006c1') $$,
  'P0001', 'Cette course a déjà été récupérée', 'Pas de double récupération');

-- 5 mauvais codes : 4, 3, 2, 1 essais restants puis blocage
select is(
  (select array_agg((confirm_delivery('00000000-0000-0000-0000-0000000006c1', '0000', 1200))->>'remaining') from generate_series(1, 5)),
  array['4', '3', '2', '1', '0'],
  'Le compteur d''essais descend à chaque mauvais code'
);
select is((confirm_delivery('00000000-0000-0000-0000-0000000006c1', '1234', 1200))->>'error',
  'Code bloqué, contactez le support', 'Bloqué, même avec le bon code ensuite');
reset role;
select results_eq(
  $$ select failed_attempts, locked_at is not null from delivery_codes where order_id = '00000000-0000-0000-0000-0000000006c1' $$,
  $$ values (5, true) $$, 'Les essais ratés sont enregistrés (pas d''annulation)'
);

-- Mauvais code puis bon code
select pg_temp.login('00000000-0000-0000-0000-000000000603');
select lives_ok($$ select mark_picked_up('00000000-0000-0000-0000-0000000006c2') $$, 'Récupérée (2)');
select is(confirm_delivery('00000000-0000-0000-0000-0000000006c2', '9999', 1000),
  '{"ok": false, "error": "Code incorrect", "remaining": 4}'::jsonb, 'Mauvais code : 4 essais restants');
select is(
  (select (j->>'ok') || '/' || (j->'order'->>'status') || '/' || (j->'order'->>'cash_received_dzd')
   from confirm_delivery('00000000-0000-0000-0000-0000000006c2', '5678', 1000) j),
  'true/delivered/1000', 'Bon code : livrée, montant reçu enregistré');
select throws_ok($$
  insert into order_tracking (order_id, driver_id, lat, lng)
  values ('00000000-0000-0000-0000-0000000006c2', '00000000-0000-0000-0000-000000000603', 36.7, 3.1)
$$, '42501', null, 'Plus de position après la livraison');

select * from finish();
rollback;
