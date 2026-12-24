-- Prix de livraison conseillé selon la distance (choix de Momo, 24/12/2026) :
-- 200 DA jusqu'à 3 km, puis 30 DA par km. Le client peut toujours proposer un
-- autre prix et le livreur négocier : la fourchette minimum / maximum reste la règle.
insert into public.platform_settings (key, value) values
  ('delivery_fee_dzd', '200'),
  ('delivery_fee_included_km', '3'),
  ('delivery_fee_per_km_dzd', '30')
on conflict (key) do update set value = excluded.value;

-- Les deux nouveaux réglages sont facultatifs : absents, ils ne changent pas
drop function public.admin_update_pricing(integer, integer, integer);
create function public.admin_update_pricing(
  p_suggested_fee_dzd integer, p_min_fee_dzd integer, p_max_fee_dzd integer,
  p_included_km integer default null, p_per_km_dzd integer default null
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.assert_admin();
  if p_min_fee_dzd is null or p_suggested_fee_dzd is null or p_max_fee_dzd is null
     or p_min_fee_dzd < 1 or p_min_fee_dzd > p_suggested_fee_dzd or p_suggested_fee_dzd > p_max_fee_dzd
     or p_max_fee_dzd > 100000 then
    raise exception 'Prix invalides : il faut minimum ≤ conseillé ≤ maximum';
  end if;
  if p_included_km not between 0 and 100 or p_per_km_dzd not between 0 and 1000 then
    raise exception 'Prix par km invalide';
  end if;
  insert into public.platform_settings (key, value)
  select v.key, v.value::text
  from (values
    ('delivery_fee_dzd', p_suggested_fee_dzd),
    ('delivery_fee_min_dzd', p_min_fee_dzd),
    ('delivery_fee_max_dzd', p_max_fee_dzd),
    ('delivery_fee_included_km', p_included_km),
    ('delivery_fee_per_km_dzd', p_per_km_dzd)
  ) v(key, value)
  where v.value is not null
  on conflict (key) do update set value = excluded.value;
end;
$$;
revoke all on function public.admin_update_pricing(integer, integer, integer, integer, integer) from public, anon;
grant execute on function public.admin_update_pricing(integer, integer, integer, integer, integer) to authenticated;
