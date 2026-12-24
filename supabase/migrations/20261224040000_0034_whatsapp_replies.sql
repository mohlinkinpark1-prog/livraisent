-- Réponses de l'admin aux messages WhatsApp : gardées à côté des questions, et
-- effacées comme elles après 90 jours. Seul le serveur les écrit, une fois parties.
alter table public.whatsapp_messages add column outgoing boolean not null default false;
