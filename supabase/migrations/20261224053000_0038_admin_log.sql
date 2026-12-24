-- Journal de l'admin (demande de Momo, 24/12/2026) : qui a changé quoi.
-- Écrit par des triggers et non par chaque fonction admin : une nouvelle fonction
-- est suivie sans y penser. Lecture par les admins, personne ne peut le modifier.

create table public.admin_log (
  id bigint generated always as identity primary key,
  admin_id uuid references public.profiles (id) on delete set null,
  action text not null check (action in ('create', 'update', 'delete')),
  target text not null,                -- table concernée
  target_id text not null,
  account_id uuid,                     -- personne concernée (sans lien : elle peut avoir été supprimée)
  label text,                          -- nom affiché au moment du changement
  changes jsonb not null default '{}', -- colonne → [avant, après]
  created_at timestamptz not null default now(),
  txid bigint not null default txid_current()
);
create index admin_log_account_idx on public.admin_log (account_id);
alter table public.admin_log enable row level security;
revoke all on public.admin_log from anon, authenticated;
grant select on public.admin_log to authenticated;
create policy "journal: admin" on public.admin_log for select to authenticated using ((select private.is_admin()));

-- Arguments du trigger : les colonnes à suivre
create function private.log_admin_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_new jsonb := to_jsonb(new);
  v_old jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else '{}' end;
  v_changes jsonb;
  v_account uuid;
  v_label text;
  v_id text := coalesce(v_new ->> 'id', v_new ->> 'key', v_new ->> 'order_id', v_new ->> 'user_id');
begin
  if not private.is_admin() then
    return null;
  end if;
  select jsonb_object_agg(c, jsonb_build_array(v_old -> c, v_new -> c)) into v_changes
  from unnest(tg_argv) c
  where v_new ->> c is distinct from v_old ->> c;
  if v_changes is null then
    return null;
  end if;

  v_account := case tg_table_name
    when 'profiles' then v_new ->> 'id'
    when 'driver_profiles' then v_new ->> 'id'
    when 'shops' then v_new ->> 'owner_id'
    else v_new ->> 'user_id' -- points, recharges, confirmations ; absent ailleurs
  end;
  -- Un compte supprimé est vidé table par table : une seule ligne suffit
  if v_account is not null and exists (
    select 1 from public.admin_log
    where account_id = v_account and action = 'delete' and txid = txid_current()
  ) then
    return null;
  end if;

  v_label := case
    when tg_table_name = 'platform_settings' then v_new ->> 'key'
    when tg_table_name = 'promo_codes' then v_new ->> 'code'
    when tg_table_name = 'shops' then v_new ->> 'name'
    when v_account is not null then (
      select coalesce(s.name, nullif(p.full_name, ''))
      from public.profiles p left join public.shops s on s.owner_id = p.id where p.id = v_account)
    else left(v_id, 8)
  end;
  insert into public.admin_log (admin_id, action, target, target_id, account_id, label, changes)
  values (auth.uid(), case when tg_op = 'INSERT' then 'create' else 'update' end, tg_table_name,
    v_id, v_account, v_label, v_changes);
  return null;
end;
$$;

-- Compte supprimé (effacé, ou vidé par erase_account) : le journal oublie aussi son
-- nom et son numéro, que la suppression vienne de l'admin ou de la personne.
create function private.log_account_deletion() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.admin_log
  set label = null,
      changes = coalesce((select jsonb_object_agg(k, '[]'::jsonb) from jsonb_object_keys(changes) k), '{}')
  where account_id = old.id;
  if private.is_admin() then
    insert into public.admin_log (admin_id, action, target, target_id, account_id, changes)
    values (auth.uid(), 'delete', 'profiles', old.id::text, old.id, jsonb_build_object('role', jsonb_build_array(old.role, null)));
  end if;
  return null;
end;
$$;
revoke all on function private.log_admin_change(), private.log_account_deletion() from public, anon, authenticated;

create trigger profiles_log_deletion after delete on public.profiles
  for each row execute function private.log_account_deletion();
create trigger profiles_log_erasure after update of full_name on public.profiles
  for each row when (new.full_name = 'Compte supprimé' and not new.is_active and old.full_name <> 'Compte supprimé')
  execute function private.log_account_deletion();

create trigger zz_admin_log after update of full_name, phone, is_active, role on public.profiles
  for each row execute function private.log_admin_change('full_name', 'phone', 'is_active', 'role');
create trigger zz_admin_log after update of name, description, phone, category, address, lat, lng on public.shops
  for each row execute function private.log_admin_change('name', 'description', 'phone', 'category', 'address', 'lat', 'lng');
create trigger zz_admin_log after update of vehicle_type, plate_number, verification_status, verification_note on public.driver_profiles
  for each row execute function private.log_admin_change('vehicle_type', 'plate_number', 'verification_status', 'verification_note');
create trigger zz_admin_log after insert or update of value on public.platform_settings
  for each row execute function private.log_admin_change('value');
create trigger zz_admin_log after update of status, shop_paid_at on public.orders
  for each row execute function private.log_admin_change('status', 'shop_paid_at', 'cancel_reason');
create trigger zz_admin_log after update of locked_at on public.delivery_codes
  for each row execute function private.log_admin_change('locked_at');
create trigger zz_admin_log after update of status on public.reports
  for each row execute function private.log_admin_change('status');
-- « recharge » et « correction » seulement : les points d'une commande ne sont pas un geste de l'admin
create trigger zz_admin_log after insert on public.points_entries
  for each row when (new.kind in ('recharge', 'adjustment')) execute function private.log_admin_change('kind', 'points', 'amount_dzd', 'note');
create trigger zz_admin_log after update of trial_ends_at on public.points_accounts
  for each row execute function private.log_admin_change('trial_ends_at');
create trigger zz_admin_log after update of status on public.recharge_requests
  for each row when (new.status = 'rejected') execute function private.log_admin_change('status', 'amount_dzd', 'note');
create trigger zz_admin_log after insert or update on public.client_confirmations
  for each row when (new.confirmed_by is not null) execute function private.log_admin_change('phone', 'confirmed_at');
create trigger zz_admin_log after insert or update of is_active on public.promo_codes
  for each row execute function private.log_admin_change('discount_dzd', 'max_uses', 'is_active');
