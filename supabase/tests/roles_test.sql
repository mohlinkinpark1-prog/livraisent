-- Tests pgTAP : création automatique du profil et inscription boutique / livreur.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(14);

create function pg_temp.login(p_id uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;

-- Inscription : le trigger crée un profil client, même si les métadonnées demandent admin
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000101', 'karim@test.dz',
   '{"full_name": "Karim", "phone": "0555123456", "role": "admin"}'),
  ('00000000-0000-0000-0000-000000000102', 'samia@test.dz',
   '{"full_name": "Samia", "phone": "12345"}'),
  ('00000000-0000-0000-0000-000000000103', 'yacine@test.dz', '{}');

select results_eq(
  $$ select role::text, full_name, phone from profiles where id = '00000000-0000-0000-0000-000000000101' $$,
  $$ values ('client', 'Karim', '0555123456') $$,
  'Le trigger crée un profil client (le rôle des métadonnées est ignoré)'
);
select is(
  (select phone from profiles where id = '00000000-0000-0000-0000-000000000102'), null,
  'Un téléphone invalide ne bloque pas l''inscription (enregistré vide)'
);

-- register_shop
select pg_temp.login('00000000-0000-0000-0000-000000000101');
select lives_ok(
  $$ select register_shop('Épicerie Karim', '12 rue Didouche Mourad, Alger', 36.7538, 3.0588, '0555123456') $$,
  'Un client peut ouvrir sa boutique'
);
select is((select role::text from profiles where id = auth.uid()), 'boutique', 'register_shop passe le rôle à boutique');
select is((select count(*)::int from shops where owner_id = auth.uid()), 1, 'La boutique est créée');
select is((select is_open from shops where owner_id = auth.uid()), false, 'Une nouvelle boutique est fermée par défaut');
select throws_ok(
  $$ select register_shop('Bis', 'Alger', 36.7, 3.0, '0555000000') $$,
  'P0001', 'Vous avez déjà une boutique ou un autre rôle',
  'Un second register_shop est refusé'
);
select throws_ok(
  $$ select register_driver('moto') $$,
  'P0001', 'Seul un compte client peut devenir livreur',
  'Une boutique ne peut pas devenir livreur'
);

-- register_driver
reset role;
select pg_temp.login('00000000-0000-0000-0000-000000000102');
select throws_ok(
  $$ select register_driver('avion') $$,
  'P0001', 'Type de véhicule invalide',
  'Un véhicule inconnu est refusé'
);
select lives_ok($$ select register_driver('moto') $$, 'Un client peut devenir livreur');
select is((select role::text from profiles where id = auth.uid()), 'livreur', 'register_driver passe le rôle à livreur');
select is((select is_online from driver_profiles where id = auth.uid()), false, 'Un nouveau livreur est hors ligne');

-- Validation des champs boutique
reset role;
select pg_temp.login('00000000-0000-0000-0000-000000000103');
select throws_ok(
  $$ select register_shop('  ', 'Alger', 36.7, 3.0, '0555000000') $$,
  'P0001', 'Le nom de la boutique est obligatoire',
  'Un nom vide est refusé'
);

-- Non connecté
reset role;
set local role anon;
select throws_ok(
  $$ select register_driver('moto') $$,
  '42501', null,
  'Un visiteur non connecté ne peut pas appeler register_driver'
);

reset role;
select * from finish();
rollback;
