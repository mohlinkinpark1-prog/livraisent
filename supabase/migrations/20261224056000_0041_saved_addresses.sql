-- Adresses enregistrées (demande de Momo, 24/12/2026) : « Maison », « Travail »…
create table public.saved_addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  label text not null check (length(trim(label)) between 1 and 40),
  address text not null check (length(trim(address)) between 1 and 300),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  created_at timestamptz not null default now(),
  unique (user_id, label) -- réenregistrer « Maison » la remplace
);
alter table public.saved_addresses enable row level security;
revoke all on public.saved_addresses from anon, authenticated;
grant select, insert, update, delete on public.saved_addresses to authenticated;
create policy "adresses: les siennes" on public.saved_addresses
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create function private.limit_saved_addresses() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.saved_addresses where user_id = new.user_id and label = new.label)
     and (select count(*) from public.saved_addresses where user_id = new.user_id) >= 10 then
    raise exception 'Dix adresses maximum : supprimez-en une dans « Mon compte »';
  end if;
  return new;
end;
$$;
revoke all on function private.limit_saved_addresses() from public, anon, authenticated;
create trigger saved_addresses_limit before insert on public.saved_addresses
  for each row execute function private.limit_saved_addresses();

create or replace function private.forget_account() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.favorite_shops where user_id = new.id;
  delete from public.saved_addresses where user_id = new.id;
  update public.promo_codes set is_active = false where new.id in (referrer_id, owner_id);
  return null;
end;
$$;
