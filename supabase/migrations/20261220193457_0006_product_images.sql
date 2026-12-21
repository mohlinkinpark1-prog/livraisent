-- Livraisent : photos des produits (Storage).
-- Bucket public en lecture ; chaque boutique écrit seulement dans son dossier
-- « {shop_id}/… » et seulement si elle est active.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('products', 'products', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Le dossier de premier niveau doit être une boutique active de l'utilisateur.
create function private.owns_shop_folder(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.shops s
    where s.id::text = (storage.foldername(p_name))[1]
      and s.owner_id = auth.uid()
      and s.is_active
  );
$$;
revoke all on function private.owns_shop_folder(text) from public, anon;
grant execute on function private.owns_shop_folder(text) to authenticated;

create policy "products images: ajout par la boutique" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'products' and private.owns_shop_folder(name));

create policy "products images: modification par la boutique" on storage.objects
  for update to authenticated
  using (bucket_id = 'products' and private.owns_shop_folder(name))
  with check (bucket_id = 'products' and private.owns_shop_folder(name));

create policy "products images: suppression par la boutique" on storage.objects
  for delete to authenticated
  using (bucket_id = 'products' and private.owns_shop_folder(name));
