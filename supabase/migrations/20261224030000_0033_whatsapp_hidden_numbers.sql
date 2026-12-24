-- Client dont WhatsApp cache le numéro derrière un nom d'utilisateur : Wassalli lui
-- demande de le partager. L'identifiant que Meta donne à la personne relie sa réponse
-- au message qui citait la commande.
alter table public.whatsapp_messages add column user_id text;
create index whatsapp_messages_user_idx on public.whatsapp_messages (user_id, sent_at desc) where user_id is not null;

revoke update on public.whatsapp_messages from service_role;
grant update (phone, handled_at) on public.whatsapp_messages to service_role;
