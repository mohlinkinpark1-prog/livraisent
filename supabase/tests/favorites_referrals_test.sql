-- Tests pgTAP : boutiques favorites (0039) et parrainage (0040).
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(23);

create function pg_temp.login(p_id uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;
create function pg_temp.errand(p_code text) returns public.orders language sql as $$
  select create_errand_with_promo(p_code, 'Marché', 36.47, 2.83, 'Cité', 36.48, 2.84, 'Un sac', 200);
$$;

insert into auth.users (id, email, is_anonymous) values
  ('00000000-0000-0000-0000-000000001001', 'parrain@test.dz', false),
  ('00000000-0000-0000-0000-000000001002', 'ami@test.dz', false),
  ('00000000-0000-0000-0000-000000001003', 'livreur@test.dz', false),
  ('00000000-0000-0000-0000-000000001004', 'admin@test.dz', false),
  ('00000000-0000-0000-0000-000000001005', 'boutique@test.dz', false),
  ('00000000-0000-0000-0000-000000001006', null, true),
  ('00000000-0000-0000-0000-000000001007', 'double@test.dz', false);
update profiles set phone = '0550000001' where id in ('00000000-0000-0000-0000-000000001001', '00000000-0000-0000-0000-000000001007');
update profiles set phone = '0550000002' where id = '00000000-0000-0000-0000-000000001002';
update profiles set phone = '0550000006' where id = '00000000-0000-0000-0000-000000001006';
update profiles set role = 'livreur' where id = '00000000-0000-0000-0000-000000001003';
update profiles set role = 'admin' where id = '00000000-0000-0000-0000-000000001004';
update profiles set role = 'boutique' where id = '00000000-0000-0000-0000-000000001005';
insert into driver_profiles (id, vehicle_type, verification_status, is_online) values ('00000000-0000-0000-0000-000000001003', 'moto', 'approved', true);
insert into shops (id, owner_id, name, address, lat, lng) values
  ('00000000-0000-0000-0000-0000000010a1', '00000000-0000-0000-0000-000000001005', 'A', 'Blida', 36.47, 2.83);

-- Favoris
select pg_temp.login('00000000-0000-0000-0000-000000001001');
select lives_ok($$ insert into favorite_shops (shop_id) values ('00000000-0000-0000-0000-0000000010a1') $$, 'Ajoute un favori');
select throws_ok($$ insert into favorite_shops (user_id, shop_id) values ('00000000-0000-0000-0000-000000001002', '00000000-0000-0000-0000-0000000010a1') $$,
  '42501', null, 'Pas pour quelqu''un d''autre');
select pg_temp.login('00000000-0000-0000-0000-000000001002');
select is((select count(*)::int from favorite_shops), 0, 'Les favoris des autres sont privés');

-- Code du parrain
select pg_temp.login('00000000-0000-0000-0000-000000001006');
select is((select count(*)::int from my_referral()), 0, 'Un invité n''a pas de code');
select pg_temp.login('00000000-0000-0000-0000-000000001001');
create temp table r on commit drop as select * from my_referral();
grant select on r to authenticated;
select matches((select code from r), '^AMI[A-Z2-9]{5}$', 'Code à partager');
select is((select code from my_referral()), (select code from r), 'Toujours le même');
select throws_ok($$ select check_promo_code((select code from r)) $$, 'P0001', 'C''est votre propre code : partagez-le avec un ami', 'Pas pour soi');
select pg_temp.login('00000000-0000-0000-0000-000000001007');
select throws_ok($$ select check_promo_code((select code from r)) $$, 'P0001', 'C''est votre propre code : partagez-le avec un ami', 'Ni avec un deuxième compte au même numéro');
select pg_temp.login('00000000-0000-0000-0000-000000001006');
select throws_ok($$ select check_promo_code((select code from r)) $$, 'P0001', 'Créez un compte avec votre numéro pour utiliser un code de parrainage', 'Pas pour un invité');

-- L'ami commande
select pg_temp.login('00000000-0000-0000-0000-000000001002');
create temp table o on commit drop as select * from pg_temp.errand((select code from r));
grant select on o to authenticated;
select is((select total_dzd from o), 100, 'L''ami gagne 100 DA');
select pg_temp.login('00000000-0000-0000-0000-000000001001');
select is((select count(*)::int from my_rewards()), 0, 'Rien pour le parrain avant la livraison');
reset role;
update orders set driver_id = '00000000-0000-0000-0000-000000001003', status = 'assigned', assigned_at = now() where id = (select id from o);
update orders set status = 'picked_up' where id = (select id from o);
update orders set status = 'delivered', delivered_at = now() where id = (select id from o);
select pg_temp.login('00000000-0000-0000-0000-000000001001');
create temp table w on commit drop as select * from my_rewards();
grant select on w to authenticated;
select results_eq('select discount_dzd from w', $$ values (100) $$, 'Livrée : le parrain gagne 100 DA');
select is((select friends::int from my_referral()), 1, 'Un ami compté');

-- La réduction du parrain
select pg_temp.login('00000000-0000-0000-0000-000000001002');
select throws_ok($$ select check_promo_code((select code from w)) $$, 'P0001', 'Code promo inconnu', 'Personnelle');
select throws_ok($$ select check_promo_code((select code from r)) $$, 'P0001', 'Vous avez déjà utilisé ce code promo', 'L''ami ne la reprend pas');
select pg_temp.login('00000000-0000-0000-0000-000000001001');
select is((pg_temp.errand((select code from w))).total_dzd, 100, 'Le parrain l''utilise');
select is((select count(*)::int from my_rewards()), 0, 'Une seule fois');

-- Admin
select pg_temp.login('00000000-0000-0000-0000-000000001004');
select is((select count(*)::int from admin_list_promos()), 0, 'Les codes de parrainage ne remplissent pas la liste');
select results_eq('select friends::int, given_dzd::int from admin_referral_stats()', 'values (1, 100)', 'Total du parrainage');

-- Compte vidé
reset role;
update orders set status = 'cancelled' where customer_id = '00000000-0000-0000-0000-000000001001';
select pg_temp.login('00000000-0000-0000-0000-000000001001');
select is((select count(*)::int from my_rewards()), 1, 'Commande annulée : la réduction revient');
select lives_ok('select delete_my_account()', 'Suppression du compte');
reset role;
select is((select count(*)::int from favorite_shops), 0, 'Plus de favoris');
select is((select count(*)::int from promo_codes where is_active), 0, 'Codes arrêtés');

select * from finish();
rollback;
