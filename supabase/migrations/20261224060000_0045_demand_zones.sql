-- 0045 : zones où partent le plus de commandes, pour la carte des courses du livreur.
-- Un livreur ne voit que les courses prêtes (RLS) : cette fonction ne lui donne que des
-- totaux par carré d'environ 1 km, sur 14 jours, et seulement là où au moins
-- 3 clients différents ont commandé. Aucune adresse ni aucun client n'en sort.
create function public.get_demand_zones()
returns table (lat double precision, lng double precision, orders integer)
language sql stable security definer set search_path = '' as $$
  select z.lat, z.lng, count(*)::integer
  from (
    select o.customer_id,
           round(coalesce(s.lat, o.pickup_lat)::numeric, 2)::double precision as lat,
           round(coalesce(s.lng, o.pickup_lng)::numeric, 2)::double precision as lng
    from public.orders o
    left join public.shops s on s.id = o.shop_id
    where o.created_at > now() - interval '14 days'
      and o.status not in ('cancelled', 'failed')
      and not o.needs_confirmation
  ) z
  where private.is_active_driver() and z.lat is not null and z.lng is not null
  group by z.lat, z.lng
  having count(distinct z.customer_id) >= 3
  order by 3 desc
  limit 30
$$;

revoke all on function public.get_demand_zones() from public, anon;
grant execute on function public.get_demand_zones() to authenticated;
