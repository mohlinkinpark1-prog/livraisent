-- Messages reçus sur le numéro WhatsApp de Wassalli (demande de Momo, 24/12/2026).
-- Ce numéro est relié à l'API de Meta : il ne s'ouvre plus dans l'application
-- WhatsApp. Ses messages se lisent donc dans l'espace admin. Recevoir est gratuit ;
-- répondre par l'API est payant, l'admin répond donc avec son propre WhatsApp.

create table public.whatsapp_messages (
  -- identifiant donné par Meta : un message renvoyé n'est pas gardé deux fois
  id text primary key,
  -- absent si la personne cache son numéro derrière un nom d'utilisateur
  phone text,
  name text,
  body text not null,
  sent_at timestamptz not null,
  handled_at timestamptz
);
create index whatsapp_messages_sent_idx on public.whatsapp_messages (sent_at desc);

alter table public.whatsapp_messages enable row level security;
revoke all on public.whatsapp_messages from anon, authenticated;
grant select on public.whatsapp_messages to authenticated;
grant select, insert, delete on public.whatsapp_messages to service_role;
create policy "messages whatsapp: lecture admin" on public.whatsapp_messages
  for select to authenticated using ((select private.is_admin()));

-- Rien n'est gardé plus de 90 jours
create function private.purge_whatsapp_messages() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.whatsapp_messages where sent_at < now() - interval '90 days';
  return null;
end;
$$;
create trigger whatsapp_messages_purge after insert on public.whatsapp_messages
  for each statement execute function private.purge_whatsapp_messages();
revoke all on function private.purge_whatsapp_messages() from public, anon, authenticated;

-- Les messages affichés d'une même personne sont traités ensemble
create function public.admin_handle_whatsapp(p_ids text[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.assert_admin();
  update public.whatsapp_messages set handled_at = now() where id = any (p_ids) and handled_at is null;
end;
$$;
revoke all on function public.admin_handle_whatsapp(text[]) from public, anon;
grant execute on function public.admin_handle_whatsapp(text[]) to authenticated;
