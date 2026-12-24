-- 0044 : le client peut appeler SON livreur depuis le suivi, comme le livreur peut
-- déjà appeler le client (0024). Seulement pendant la course (assignée ou récupérée),
-- et jamais pour une commande non confirmée par WhatsApp : sinon une fausse
-- commande suffirait pour récolter les numéros des livreurs.
create function public.get_course_driver_phone(p_order_id uuid)
returns text
language sql stable security definer set search_path = '' as $$
  select p.phone
  from public.orders o
  join public.profiles p on p.id = o.driver_id
  where o.id = p_order_id
    and o.customer_id = (select auth.uid())
    and o.status in ('assigned', 'picked_up')
    and not o.needs_confirmation
$$;

revoke all on function public.get_course_driver_phone(uuid) from public, anon;
grant execute on function public.get_course_driver_phone(uuid) to authenticated;
