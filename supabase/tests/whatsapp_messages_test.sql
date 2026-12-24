-- Tests pgTAP : messages WhatsApp reçus (0032, 0033).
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

insert into auth.users (id, email, is_anonymous, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000f01', 'client-w@test.dz', false, '{"full_name":"Client","phone":"0555000011"}'),
  ('00000000-0000-0000-0000-000000000f02', 'admin-w@test.dz', false, '{"full_name":"Admin","phone":"0555000012"}');
update profiles set role = 'admin' where id = '00000000-0000-0000-0000-000000000f02';

insert into whatsapp_messages (id, phone, name, body, sent_at) values ('vieux', '213555000011', 'Client', 'Ancien', now() - interval '91 days');
insert into whatsapp_messages (id, phone, name, body, sent_at) values
  ('a', '213555000011', 'Client', 'Bonjour', now()), ('b', '213555000011', 'Client', 'Où est ma commande ?', now());
select is((select count(*)::int from whatsapp_messages where id = 'vieux'), 0, 'Effacé après 90 jours');

select pg_temp.login('00000000-0000-0000-0000-000000000f01');
select is((select count(*)::int from whatsapp_messages), 0, 'Un client ne lit rien');
select throws_ok($$ select admin_handle_whatsapp(array['a']) $$, null, null, 'Un client ne traite rien');
select throws_ok($$ insert into whatsapp_messages (id, body, sent_at) values ('x', 'faux', now()) $$, '42501', null, 'Un client n''écrit rien');

select pg_temp.login('00000000-0000-0000-0000-000000000f02');
select is((select count(*)::int from whatsapp_messages), 2, 'L''admin lit tout');
select throws_ok($$ insert into whatsapp_messages (id, body, sent_at) values ('x', 'faux', now()) $$, '42501', null, 'L''admin n''invente pas de message');
select lives_ok($$ select admin_handle_whatsapp(array['a']) $$, 'L''admin marque un message traité');
select is((select array_agg(id) from whatsapp_messages where handled_at is null), array['b'], 'Seul ce message est traité');

-- Numéro partagé à notre demande : le serveur complète le message, sans pouvoir le réécrire
select set_config('role', 'service_role', true);
select lives_ok($$ update whatsapp_messages set phone = '213555000099', handled_at = now() where id = 'b' $$, 'Le serveur range un numéro partagé');
select throws_ok($$ update whatsapp_messages set body = 'faux' where id = 'b' $$, '42501', null, 'Le serveur ne réécrit pas un message');

select * from finish();
rollback;
