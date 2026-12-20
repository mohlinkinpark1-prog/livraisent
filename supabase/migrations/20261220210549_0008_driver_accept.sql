-- Livraisent : un livreur accepte une course prête.
-- L'UPDATE conditionnel (driver_id is null and status = 'ready') prend le
-- verrou de ligne : si deux livreurs acceptent en même temps, le second
-- relit la ligne déjà prise et ne modifie rien → « Course déjà prise ».
create function public.driver_accept_order(p_order_id uuid) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_order public.orders;
begin
  if v_uid is null then
    raise exception 'Connexion requise';
  end if;

  if not exists (
    select 1
    from public.profiles p
    join public.driver_profiles d on d.id = p.id
    where p.id = v_uid and p.role = 'livreur' and p.is_active and d.is_active
  ) then
    raise exception 'Réservé aux livreurs';
  end if;

  if not exists (select 1 from public.driver_profiles where id = v_uid and is_online) then
    raise exception 'Passez en ligne pour accepter une course';
  end if;

  -- Une course à la fois : le livreur encaisse et remet l'argent course par course
  if exists (
    select 1 from public.orders
    where driver_id = v_uid and status in ('assigned', 'picked_up')
  ) then
    raise exception 'Terminez d''abord votre course en cours';
  end if;

  update public.orders
  set driver_id = v_uid, status = 'assigned', assigned_at = now()
  where id = p_order_id and driver_id is null and status = 'ready'
  returning * into v_order;

  if not found then
    raise exception 'Course déjà prise';
  end if;
  return v_order;
end;
$$;

revoke all on function public.driver_accept_order(uuid) from public, anon;
grant execute on function public.driver_accept_order(uuid) to authenticated;
