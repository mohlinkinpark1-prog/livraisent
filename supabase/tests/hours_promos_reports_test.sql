-- Tests pgTAP : heures d'ouverture, promotions et signalements.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(15);

create function pg_temp.login(p_id uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;

-- Horaires : 08:00–20:00 le lundi (1), 18:00–02:00 le samedi (6), fermé le reste
select ok(private.within_opening_hours(null, now()), 'Sans horaires : toujours dans les heures');
select ok(private.within_opening_hours(
  '[null, {"open":"08:00","close":"20:00"}, null, null, null, null, {"open":"18:00","close":"02:00"}]',
  '2026-12-21 09:30:00+01'), 'Lundi 9 h 30 : ouvert');
select ok(not private.within_opening_hours(
  '[null, {"open":"08:00","close":"20:00"}, null, null, null, null, {"open":"18:00","close":"02:00"}]',
  '2026-12-21 20:00:00+01'), 'Lundi 20 h : fermé');
select ok(private.within_opening_hours(
  '[null, {"open":"08:00","close":"20:00"}, null, null, null, null, {"open":"18:00","close":"02:00"}]',
  '2026-12-20 01:30:00+01'), 'Dimanche 1 h 30 : créneau du samedi soir');
select ok(not private.within_opening_hours(
  '[null, {"open":"08:00","close":"20:00"}, null, null, null, null, {"open":"18:00","close":"02:00"}]',
  '2026-12-20 03:00:00+01'), 'Dimanche 3 h : fermé');
select ok(not private.valid_opening_hours('[{"open":"8h","close":"20:00"}, null, null, null, null, null, null]'), 'Heure mal écrite refusée');
select ok(not private.valid_opening_hours('[null, null]'), 'Il faut 7 jours');

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000f01', 'client-promo@test.dz'),
  ('00000000-0000-0000-0000-000000000f02', 'boutique-promo@test.dz'),
  ('00000000-0000-0000-0000-000000000f03', 'autre-promo@test.dz');
update profiles set role = 'boutique' where id = '00000000-0000-0000-0000-000000000f02';
insert into shops (id, owner_id, name, address, lat, lng, is_open) values
  ('00000000-0000-0000-0000-000000000fa1', '00000000-0000-0000-0000-000000000f02', 'Promo', 'Alger', 36.75, 3.05, true);
insert into products (id, shop_id, name, price_dzd, promo_price_dzd, promo_ends_at) values
  ('00000000-0000-0000-0000-000000000fb1', '00000000-0000-0000-0000-000000000fa1', 'Huile', 600, 500, now() + interval '1 day'),
  ('00000000-0000-0000-0000-000000000fb2', '00000000-0000-0000-0000-000000000fa1', 'Sucre', 150, 100, now() - interval '1 day');
select throws_ok($$ update products set promo_price_dzd = 700 where id = '00000000-0000-0000-0000-000000000fb1' $$,
  '23514', null, 'Promo plus chère que le prix refusée');

select pg_temp.login('00000000-0000-0000-0000-000000000f01');
create temp table t_o as select * from create_order('00000000-0000-0000-0000-000000000fa1',
  '[{"product_id":"00000000-0000-0000-0000-000000000fb1","quantity":2},{"product_id":"00000000-0000-0000-0000-000000000fb2","quantity":1}]',
  'Alger', 36.75, 3.05);
grant select on t_o to authenticated;
select is((select subtotal_dzd from t_o), 1150, 'Promo en cours appliquée, promo expirée ignorée');
select results_eq($$ select unit_price_dzd from order_items where order_id = (select id from t_o) order by unit_price_dzd $$,
  $$ values (150), (500) $$, 'Prix unitaires enregistrés');

-- Boutique hors horaires : commande refusée
reset role;
update shops set opening_hours = '[null, null, null, null, null, null, null]' where id = '00000000-0000-0000-0000-000000000fa1';
select pg_temp.login('00000000-0000-0000-0000-000000000f01');
select throws_ok($$ select create_order('00000000-0000-0000-0000-000000000fa1',
  '[{"product_id":"00000000-0000-0000-0000-000000000fb1","quantity":1}]', 'Alger', 36.75, 3.05) $$,
  'P0001', 'Boutique fermée à cette heure', 'Hors horaires : refus');

-- Signalements
select lives_ok($$ select create_report('retard', 'Livreur très en retard', (select id from t_o)) $$, 'Le client signale sur sa commande');
select pg_temp.login('00000000-0000-0000-0000-000000000f03');
select throws_ok($$ select create_report('autre', 'Hop', (select id from t_o)) $$, 'P0001', 'Commande introuvable', 'Pas sur la commande d''un autre');
select is((select count(*)::int from reports), 0, 'Un autre ne voit pas les signalements');
select throws_ok($$ select admin_resolve_report((select id from reports limit 1)) $$, 'P0001', null, 'Seul l''admin traite');

select * from finish();
rollback;
