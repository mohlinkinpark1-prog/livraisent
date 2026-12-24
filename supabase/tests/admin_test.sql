-- Tests pgTAP : espace admin (tâche 16).
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(20);

create function pg_temp.login(p_id uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000801', 'admin@test.dz'),
  ('00000000-0000-0000-0000-000000000802', 'boutique@test.dz'),
  ('00000000-0000-0000-0000-000000000803', 'livreur@test.dz'),
  ('00000000-0000-0000-0000-000000000804', 'client@test.dz');
update profiles set role = 'admin' where id = '00000000-0000-0000-0000-000000000801';
update profiles set role = 'boutique' where id = '00000000-0000-0000-0000-000000000802';
update profiles set role = 'livreur' where id = '00000000-0000-0000-0000-000000000803';
insert into driver_profiles (id, vehicle_type, is_online) values ('00000000-0000-0000-0000-000000000803', 'moto', true);
-- Comptes livreurs déjà vérifiés (voir driver_verification_test.sql)
update driver_profiles set verification_status = 'approved';
insert into shops (id, owner_id, name, address, lat, lng, is_open) values
  ('00000000-0000-0000-0000-0000000008a1', '00000000-0000-0000-0000-000000000802', 'A', 'Ghazaouet', 35.09, -1.84, true);
insert into orders (id, customer_id, shop_id, status, subtotal_dzd, delivery_fee_dzd, total_dzd,
                    shop_amount_dzd, driver_amount_dzd, platform_amount_dzd, delivery_address, delivery_lat, delivery_lng)
values ('00000000-0000-0000-0000-0000000008c1', '00000000-0000-0000-0000-000000000804', '00000000-0000-0000-0000-0000000008a1',
        'accepted', 1000, 200, 1200, 1000, 200, 0, 'Sidi Amar', 35.08, -1.80);
insert into delivery_codes (order_id, code, failed_attempts, locked_at)
values ('00000000-0000-0000-0000-0000000008c1', '1234', 5, now());

-- Un non-admin est refusé partout
select pg_temp.login('00000000-0000-0000-0000-000000000804');
select throws_ok($$ select admin_set_account_active('00000000-0000-0000-0000-000000000802', false) $$,
  'P0001', 'Réservé aux administrateurs', 'Un client ne peut pas désactiver un compte');
select throws_ok($$ select admin_cancel_order('00000000-0000-0000-0000-0000000008c1', 'test') $$,
  'P0001', 'Réservé aux administrateurs', 'Un client ne peut pas annuler via l''admin');
select throws_ok($$ select admin_unlock_delivery_code('00000000-0000-0000-0000-0000000008c1') $$,
  'P0001', 'Réservé aux administrateurs', 'Un client ne peut pas débloquer un code');
select throws_ok($$ select admin_update_pricing(200, 100, 3000) $$,
  'P0001', 'Réservé aux administrateurs', 'Un client ne peut pas changer les prix');

-- L'admin voit tout
select pg_temp.login('00000000-0000-0000-0000-000000000801');
select is((select count(*)::int from orders where id = '00000000-0000-0000-0000-0000000008c1'), 1, 'L''admin voit la commande');
select is((select count(*)::int from profiles where id in (
  '00000000-0000-0000-0000-000000000802', '00000000-0000-0000-0000-000000000803', '00000000-0000-0000-0000-000000000804')), 3,
  'L''admin voit tous les comptes');

-- Désactivation
select throws_ok($$ select admin_set_account_active('00000000-0000-0000-0000-000000000801', false) $$,
  'P0001', 'Vous ne pouvez pas désactiver votre propre compte', 'L''admin ne se désactive pas lui-même');
select lives_ok($$ select admin_set_account_active('00000000-0000-0000-0000-000000000802', false) $$, 'Désactive la boutique');
select results_eq($$ select is_active, is_open from shops where id = '00000000-0000-0000-0000-0000000008a1' $$,
  $$ values (false, false) $$, 'La boutique est masquée et fermée');
select lives_ok($$ select admin_set_account_active('00000000-0000-0000-0000-000000000803', false) $$, 'Désactive le livreur');
select results_eq($$ select is_active, is_online from driver_profiles where id = '00000000-0000-0000-0000-000000000803' $$,
  $$ values (false, false) $$, 'Le livreur est désactivé et hors ligne');
select lives_ok($$ select admin_set_account_active('00000000-0000-0000-0000-000000000802', true) $$, 'Réactive la boutique');

-- Code bloqué
select lives_ok($$ select admin_unlock_delivery_code('00000000-0000-0000-0000-0000000008c1') $$, 'Débloque le code');
select results_eq($$ select failed_attempts, locked_at is null from delivery_codes where order_id = '00000000-0000-0000-0000-0000000008c1' $$,
  $$ values (0, true) $$, 'Compteur remis à zéro, code débloqué');

-- Annulation
select results_eq($$ select status::text, cancel_reason, cancelled_by::text from admin_cancel_order('00000000-0000-0000-0000-0000000008c1', ' Boutique injoignable ') $$,
  $$ values ('cancelled', 'Boutique injoignable', 'admin') $$, 'L''admin annule avec un motif');

-- Prix
select throws_ok($$ select admin_update_pricing(50, 100, 3000) $$,
  'P0001', 'Prix invalides : il faut minimum ≤ conseillé ≤ maximum', 'Prix conseillé sous le minimum refusé');
select lives_ok($$ select admin_update_pricing(250, 150, 2000) $$, 'Nouveaux prix enregistrés');
select is((select value from platform_settings where key = 'delivery_fee_per_km_dzd'), '30', 'Sans prix par km : inchangé');
select throws_ok($$ select admin_update_pricing(250, 150, 2000, 3, -1) $$, 'P0001', 'Prix par km invalide', 'Prix par km négatif refusé');
select lives_ok($$ select admin_update_pricing(250, 150, 2000, 2, 40) $$, 'Prix par km enregistré');

select * from finish();
rollback;
