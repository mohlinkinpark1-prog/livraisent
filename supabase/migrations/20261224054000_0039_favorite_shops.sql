-- Boutiques favorites (demande de Momo, 24/12/2026) : chacun gère les siennes.
-- user_id vise auth.users et non profiles : sinon l'API verrait deux chemins entre
-- shops et profiles (propriétaire, favoris) et refuserait les requêtes de l'admin.
create table public.favorite_shops (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  shop_id uuid not null references public.shops (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, shop_id)
);
create index favorite_shops_shop_idx on public.favorite_shops (shop_id);
alter table public.favorite_shops enable row level security;
revoke all on public.favorite_shops from anon, authenticated;
grant select, insert, delete on public.favorite_shops to authenticated;
create policy "favoris: les siens" on public.favorite_shops
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Compte vidé (erase_account garde le profil si des commandes existent) : ses
-- favoris partent aussi
create function private.forget_account() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.favorite_shops where user_id = new.id;
  return null;
end;
$$;
revoke all on function private.forget_account() from public, anon, authenticated;
create trigger profiles_forget_account after update of full_name on public.profiles
  for each row when (new.full_name = 'Compte supprimé' and not new.is_active)
  execute function private.forget_account();
