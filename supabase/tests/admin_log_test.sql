-- Tests pgTAP : journal de l'admin (0038).
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(16);

create function pg_temp.login(p_id uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;
create function pg_temp.last_log() returns table (action text, target text, label text, changes jsonb) language sql as $$
  select action, target, label, changes from public.admin_log order by id desc limit 1;
$$;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000f01', 'client@test.dz'),
  ('00000000-0000-0000-0000-000000000f02', 'boutique@test.dz'),
  ('00000000-0000-0000-0000-000000000f03', 'client2@test.dz'),
  ('00000000-0000-0000-0000-000000000f04', 'admin@test.dz');
update profiles set full_name = 'Amine', phone = '0550000001' where id = '00000000-0000-0000-0000-000000000f01';
update profiles set full_name = 'Lina' where id = '00000000-0000-0000-0000-000000000f03';
update profiles set role = 'boutique' where id = '00000000-0000-0000-0000-000000000f02';
update profiles set role = 'admin' where id = '00000000-0000-0000-0000-000000000f04';
insert into shops (id, owner_id, name, address, lat, lng, is_open) values
  ('00000000-0000-0000-0000-000000000fa1', '00000000-0000-0000-0000-000000000f02', 'Épicerie A', 'Blida', 36.47, 2.83, true);
insert into orders (id, customer_id, shop_id, status, subtotal_dzd, delivery_fee_dzd, total_dzd,
  shop_amount_dzd, driver_amount_dzd, platform_amount_dzd, delivery_address, delivery_lat, delivery_lng) values
  ('00000000-0000-0000-0000-000000000fc1', '00000000-0000-0000-0000-000000000f01', '00000000-0000-0000-0000-000000000fa1', 'accepted',
    1000, 200, 1200, 1000, 200, 0, 'Blida', 36.47, 2.83);
insert into delivery_codes (order_id, code, failed_attempts, locked_at) values ('00000000-0000-0000-0000-000000000fc1', '1234', 5, now());

-- Une personne qui change son propre compte n'est pas dans le journal
select pg_temp.login('00000000-0000-0000-0000-000000000f01');
update profiles set full_name = 'Amine B' where id = '00000000-0000-0000-0000-000000000f01';
select is((select count(*)::int from admin_log), 0, 'Un client ne lit pas le journal');
select throws_ok($$ insert into admin_log (action, target, target_id) values ('update', 'x', 'x') $$, '42501', null, 'Ni n''y écrit');

select pg_temp.login('00000000-0000-0000-0000-000000000f04');
select is((select count(*)::int from admin_log), 0, 'Le changement du client n''y est pas');
select throws_ok($$ delete from admin_log $$, '42501', null, 'L''admin ne l''efface pas');

select admin_update_account('00000000-0000-0000-0000-000000000f01', 'Amine Belkacem', '0550000001');
select results_eq('select * from pg_temp.last_log()',
  $$ values ('update', 'profiles', 'Amine Belkacem', '{"full_name": ["Amine B", "Amine Belkacem"]}'::jsonb) $$, 'Nom corrigé : avant et après, sans le téléphone inchangé');
select is((select admin_id from admin_log order by id desc limit 1), '00000000-0000-0000-0000-000000000f04'::uuid, 'Avec l''auteur');

select admin_update_pricing(200, 100, 3000, 3, 40);
select results_eq('select * from pg_temp.last_log()',
  $$ values ('update', 'platform_settings', 'delivery_fee_per_km_dzd', '{"value": ["30", "40"]}'::jsonb) $$, 'Prix changé');
select is((select count(*)::int from admin_log where target = 'platform_settings'), 1, 'Seul le réglage changé est noté');

select admin_recharge_points('00000000-0000-0000-0000-000000000f02', 1000, 'espèces');
select results_eq($$ select label, changes -> 'points' from pg_temp.last_log() $$, $$ values ('Épicerie A', '[null, 100]'::jsonb) $$, 'Recharge');
select admin_unlock_delivery_code('00000000-0000-0000-0000-000000000fc1');
select results_eq($$ select target, label from pg_temp.last_log() $$, $$ values ('delivery_codes', '00000000') $$, 'Code débloqué');
select admin_cancel_order('00000000-0000-0000-0000-000000000fc1', 'Rupture');
select results_eq($$ select target, changes -> 'status' from pg_temp.last_log() $$, $$ values ('orders', '["accepted", "cancelled"]'::jsonb) $$, 'Commande annulée');
select admin_create_promo('BIENVENUE', 100, 10);
select results_eq($$ select action, label from pg_temp.last_log() $$, $$ values ('create', 'BIENVENUE') $$, 'Code promo créé');

-- Suppression : une ligne, et plus de nom ni de numéro
select admin_delete_account('00000000-0000-0000-0000-000000000f01'); -- a une commande : compte vidé
select results_eq('select * from pg_temp.last_log()',
  $$ values ('delete', 'profiles', null::text, '{"role": ["client", null]}'::jsonb) $$, 'Compte vidé : une seule ligne');
select results_eq($$ select label, changes from admin_log where account_id = '00000000-0000-0000-0000-000000000f01' and action = 'update' $$,
  $$ values (null::text, '{"full_name": []}'::jsonb) $$, 'Le journal oublie le nom de la personne supprimée');
select admin_update_account('00000000-0000-0000-0000-000000000f03', 'Lina Z', '0550000003');
select admin_delete_account('00000000-0000-0000-0000-000000000f03'); -- sans commande : compte effacé
select is((select count(*)::int from admin_log where account_id = '00000000-0000-0000-0000-000000000f03' and action = 'delete'), 1, 'Compte effacé : noté aussi');
select is((select count(*)::int from admin_log where changes::text like '%Lina%' or label like '%Lina%' or changes::text like '%0550000003%'), 0, 'Sans trace de son nom ni de son numéro');

select * from finish();
rollback;
