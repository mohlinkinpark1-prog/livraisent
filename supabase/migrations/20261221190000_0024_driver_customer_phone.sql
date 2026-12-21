-- 0024 : le livreur peut appeler le client pendant SA course.
-- Le numéro du client reste privé (profiles : lecture soi-même ou admin) ;
-- cette fonction ne le donne qu'au livreur assigné, et seulement tant que la
-- course est en cours (assignée ou récupérée). Après livraison : plus rien.
create function public.get_course_customer_phone(p_order_id uuid)
returns text
language sql stable security definer set search_path = '' as $$
  select p.phone
  from public.orders o
  join public.profiles p on p.id = o.customer_id
  where o.id = p_order_id
    and o.driver_id = (select auth.uid())
    and o.status in ('assigned', 'picked_up')
$$;

revoke all on function public.get_course_customer_phone(uuid) from public, anon;
grant execute on function public.get_course_customer_phone(uuid) to authenticated;
