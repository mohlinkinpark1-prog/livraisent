-- Tests pgTAP : vérification des livreurs avant la première course.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(22);

create function pg_temp.login(p_id uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000b01', 'livreur@test.dz'),
  ('00000000-0000-0000-0000-000000000b02', 'velo@test.dz'),
  ('00000000-0000-0000-0000-000000000b03', 'admin@test.dz'),
  ('00000000-0000-0000-0000-000000000b04', 'client@test.dz');
update profiles set role = 'admin' where id = '00000000-0000-0000-0000-000000000b03';

-- Deux nouveaux livreurs : moto et vélo
select pg_temp.login('00000000-0000-0000-0000-000000000b01');
select is((select verification_status from register_driver('moto')), 'none', 'Un nouveau livreur n''est pas vérifié');
select pg_temp.login('00000000-0000-0000-0000-000000000b02');
select register_driver('vélo');

-- Pas en ligne, pas de course tant que le compte n'est pas vérifié
select pg_temp.login('00000000-0000-0000-0000-000000000b01');
select throws_ok($$ update driver_profiles set is_online = true where id = auth.uid() $$,
  'P0001', 'Votre compte livreur doit être vérifié avant de passer en ligne', 'Pas en ligne avant vérification');
select throws_ok($$ update driver_profiles set verification_status = 'approved' where id = auth.uid() $$,
  '42501', null, 'Le livreur ne se valide pas lui-même');

-- Une course ouverte reste invisible
select pg_temp.login('00000000-0000-0000-0000-000000000b04');
select create_errand('A', 35.09, -1.86, 'B', 35.08, -1.80, 'Sac', 300);
select pg_temp.login('00000000-0000-0000-0000-000000000b01');
select is((select count(*)::int from orders), 0, 'Un livreur non vérifié ne voit pas les courses');

-- Documents : dans son dossier seulement, noms connus seulement
select lives_ok($$ insert into storage.objects (bucket_id, name) values ('driver-documents', '00000000-0000-0000-0000-000000000b01/identite') $$,
  'Le livreur dépose sa pièce d''identité');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('driver-documents', '00000000-0000-0000-0000-000000000b02/identite') $$,
  '42501', null, 'Pas de dépôt dans le dossier d''un autre');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('driver-documents', '00000000-0000-0000-0000-000000000b01/autre') $$,
  '42501', null, 'Nom de document inconnu refusé');
select throws_ok($$ select submit_driver_documents('12345 116 16') $$, 'P0001',
  'Document manquant : permis de conduire', 'Le permis est obligatoire pour une moto');
insert into storage.objects (bucket_id, name) values
  ('driver-documents', '00000000-0000-0000-0000-000000000b01/permis'),
  ('driver-documents', '00000000-0000-0000-0000-000000000b01/plaque');
select throws_ok($$ select submit_driver_documents('abc') $$, 'P0001',
  'Numéro d''immatriculation invalide (ex. 12345 116 16)', 'Plaque invalide refusée');
select results_eq($$ select verification_status, plate_number from submit_driver_documents(' 12345  116 16 ') $$,
  $$ values ('pending', '12345 116 16') $$, 'Documents envoyés pour vérification');
select throws_ok($$ select submit_driver_documents('12345 116 16') $$, 'P0001',
  'Vos documents sont déjà en cours de vérification', 'Pas de double envoi');
select is_empty($$ update storage.objects set owner = auth.uid() where name = '00000000-0000-0000-0000-000000000b01/identite' returning name $$,
  'Documents figés pendant la vérification');
select is((select count(*)::int from storage.objects where bucket_id = 'driver-documents'), 3, 'Le livreur voit ses documents');

-- Le vélo n'a besoin que de la pièce d'identité
select pg_temp.login('00000000-0000-0000-0000-000000000b02');
select is((select count(*)::int from storage.objects where bucket_id = 'driver-documents'), 0, 'Un livreur ne voit pas les documents des autres');
insert into storage.objects (bucket_id, name) values ('driver-documents', '00000000-0000-0000-0000-000000000b02/identite');
select results_eq($$ select verification_status, plate_number from submit_driver_documents('n''importe') $$,
  $$ values ('pending', null::text) $$, 'Vélo : la pièce d''identité suffit');

-- Seul l'admin décide
select throws_ok($$ select admin_review_driver('00000000-0000-0000-0000-000000000b01', true) $$, 'P0001',
  'Réservé aux administrateurs', 'Un livreur ne peut pas valider');
select pg_temp.login('00000000-0000-0000-0000-000000000b03');
select is((select count(*)::int from storage.objects where bucket_id = 'driver-documents'), 4, 'L''admin voit tous les documents');
select throws_ok($$ select admin_review_driver('00000000-0000-0000-0000-000000000b02', false, ' ') $$, 'P0001',
  'Indiquez au livreur ce qu''il doit corriger', 'Un refus demande un motif');
select results_eq($$ select verification_status, verification_note from admin_review_driver('00000000-0000-0000-0000-000000000b02', false, 'Photo floue') $$,
  $$ values ('rejected', 'Photo floue') $$, 'Refus avec motif');
select is((select verification_status from admin_review_driver('00000000-0000-0000-0000-000000000b01', true)), 'approved', 'Validation');

-- Après validation : en ligne et courses visibles
select pg_temp.login('00000000-0000-0000-0000-000000000b01');
select lives_ok($$ update driver_profiles set is_online = true where id = auth.uid() $$, 'Le livreur vérifié passe en ligne');
select is((select count(*)::int from orders where status = 'ready'), 1, 'Le livreur vérifié voit la course');

select * from finish();
rollback;
