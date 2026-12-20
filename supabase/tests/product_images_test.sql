-- Tests pgTAP : photos produits (bucket Storage « products »).
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(6);

create function pg_temp.login(p_id uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000901', 'boutique-a@test.dz'),
  ('00000000-0000-0000-0000-000000000902', 'boutique-b@test.dz');
update profiles set role = 'boutique'
  where id in ('00000000-0000-0000-0000-000000000901', '00000000-0000-0000-0000-000000000902');
insert into shops (id, owner_id, name, address, lat, lng) values
  ('00000000-0000-0000-0000-0000000009a1', '00000000-0000-0000-0000-000000000901', 'A', 'Alger', 36.75, 3.05),
  ('00000000-0000-0000-0000-0000000009b1', '00000000-0000-0000-0000-000000000902', 'B', 'Alger', 36.75, 3.05);

select is((select public from storage.buckets where id = 'products'), true, 'Le bucket products est public en lecture');

select pg_temp.login('00000000-0000-0000-0000-000000000901');
select lives_ok(
  $$ insert into storage.objects (bucket_id, name) values ('products', '00000000-0000-0000-0000-0000000009a1/pain.jpg') $$,
  'Une boutique dépose une photo dans son dossier'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('products', '00000000-0000-0000-0000-0000000009b1/pirate.jpg') $$,
  '42501', null,
  'Une boutique ne dépose rien dans le dossier d''une autre'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('products', 'pas-un-uuid/x.jpg') $$,
  '42501', null,
  'Un dossier qui n''est pas une boutique est refusé'
);

-- Suppression : Supabase interdit le DELETE SQL direct (API Storage seulement) ;
-- on vérifie la condition utilisée par la policy de suppression.
select pg_temp.login('00000000-0000-0000-0000-000000000902');
select is(
  private.owns_shop_folder('00000000-0000-0000-0000-0000000009a1/pain.jpg'), false,
  'Une autre boutique ne peut pas supprimer la photo'
);
reset role;

-- Boutique désactivée par l'admin : plus aucun dépôt
update shops set is_active = false where id = '00000000-0000-0000-0000-0000000009a1';
select pg_temp.login('00000000-0000-0000-0000-000000000901');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('products', '00000000-0000-0000-0000-0000000009a1/autre.jpg') $$,
  '42501', null,
  'Une boutique désactivée ne dépose plus de photo'
);

select * from finish();
rollback;
