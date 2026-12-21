-- Sort les helpers RLS (security definer) de l'API publique : le schéma
-- public est exposé par PostgREST (/rest/v1/rpc/...), le schéma private non.
-- Les policies référencent les fonctions par identifiant interne : elles
-- continuent de fonctionner après le déplacement.
create schema if not exists private;
revoke all on schema private from public;
-- anon et authenticated doivent pouvoir exécuter les helpers quand une policy les appelle
grant usage on schema private to anon, authenticated;

alter function public.is_admin() set schema private;
alter function public.is_active_driver() set schema private;
alter function public.owns_shop(uuid) set schema private;
alter function public.is_order_customer(uuid) set schema private;
alter function public.is_order_shop(uuid) set schema private;
alter function public.is_order_driver(uuid) set schema private;
alter function public.is_open_course(uuid) set schema private;
alter function public.can_see_order(uuid) set schema private;

-- Les helpers s'appellent entre eux : chemin de recherche explicite
alter function private.is_open_course(uuid) set search_path = public, private;
alter function private.can_see_order(uuid) set search_path = public, private;

-- Trigger updated_at : chemin de recherche figé (alerte du linter Supabase)
alter function public.set_updated_at() set search_path = '';
