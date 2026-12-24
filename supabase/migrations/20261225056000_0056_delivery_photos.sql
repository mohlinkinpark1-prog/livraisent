-- Photo à la livraison, en plus du code (demande de Momo, 24/12/2026), pour régler les litiges.
-- « {id de la commande}/livraison », espace privé : client, livreur de la course et admin.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('delivery-photos', 'delivery-photos', false, 5242880, array['image/jpeg'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Prise pendant la livraison seulement : plus aucun changement après
create function private.can_upload_delivery_photo(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.orders o
    where p_name = o.id::text || '/livraison' and o.driver_id = auth.uid() and o.status = 'picked_up'
  );
$$;
create function private.can_read_delivery_photo(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_admin() or exists (
    select 1 from public.orders o
    where o.id::text = (storage.foldername(p_name))[1] and auth.uid() in (o.customer_id, o.driver_id)
  );
$$;
revoke all on function private.can_upload_delivery_photo(text), private.can_read_delivery_photo(text) from public, anon;
grant execute on function private.can_upload_delivery_photo(text), private.can_read_delivery_photo(text) to authenticated;

create policy "livraisons: lecture client, livreur, admin" on storage.objects
  for select to authenticated using (bucket_id = 'delivery-photos' and private.can_read_delivery_photo(name));
create policy "livraisons: dépôt par le livreur" on storage.objects
  for insert to authenticated with check (bucket_id = 'delivery-photos' and private.can_upload_delivery_photo(name));
create policy "livraisons: remplacement par le livreur" on storage.objects
  for update to authenticated
  using (bucket_id = 'delivery-photos' and private.can_upload_delivery_photo(name))
  with check (bucket_id = 'delivery-photos' and private.can_upload_delivery_photo(name));

alter table public.orders add column delivery_photo_path text;

-- À la livraison, la commande garde la trace de la photo déposée (confirm_delivery ne change pas)
create function private.keep_delivery_photo() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  select name into new.delivery_photo_path from storage.objects
  where bucket_id = 'delivery-photos' and name = new.id::text || '/livraison';
  return new;
end;
$$;
revoke all on function private.keep_delivery_photo() from public, anon, authenticated;
create trigger orders_keep_delivery_photo before update of status on public.orders
  for each row when (new.status = 'delivered' and old.status is distinct from new.status)
  execute function private.keep_delivery_photo();

-- ---------------------------------------------------------------------------
-- Ménage quotidien des photos, demandé par l'app (elle seule peut effacer un fichier) :
--   * portes : plus dans une adresse enregistrée, une commande en cours ou répétée ;
--   * livraisons : 90 jours après.
-- ---------------------------------------------------------------------------
-- « recurring_orders » arrive en 0057, qui complète cette fonction.
create function public.photos_to_purge() returns table (bucket text, path text)
language sql stable security definer set search_path = '' as $$
  select s.bucket_id, s.name from storage.objects s
  where s.bucket_id = 'door-photos' and s.created_at < now() - interval '1 day'
    and not exists (select 1 from public.saved_addresses a where a.photo_path = s.name)
    and not exists (
      select 1 from public.order_places pl join public.orders o on o.id = pl.order_id
      where pl.photo_path = s.name and o.status not in ('delivered', 'failed', 'cancelled'))
  union all
  select s.bucket_id, s.name from storage.objects s
  where s.bucket_id = 'delivery-photos' and s.created_at < now() - interval '90 days'
  limit 500;
$$;
revoke all on function public.photos_to_purge() from public, anon, authenticated;
grant execute on function public.photos_to_purge() to service_role;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') and exists (select 1 from pg_extension where extname = 'pg_net') then
    perform cron.schedule('wassalli-photos', '20 2 * * *', $job$
      select net.http_post(
        url := (select value from public.platform_settings where key = 'app_url') || '/api/cron/photos',
        body := '{}'::jsonb, headers := '{"Content-Type": "application/json"}'::jsonb)
    $job$);
  end if;
end;
$$;
