-- Lien de suivi pour celui qui reçoit un colis, sans compte (demande de Momo, 24/12/2026).
-- Le lien contient un secret de 122 bits, connu du seul expéditeur, qui l'envoie par WhatsApp.
-- La page publique ne montre ni adresse, ni téléphone, ni contenu, ni code de livraison.
create table public.tracking_links (
  order_id uuid primary key references public.orders (id) on delete cascade,
  token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  created_at timestamptz not null default now()
);
alter table public.tracking_links enable row level security;
revoke all on public.tracking_links from anon, authenticated;
grant select on public.tracking_links to authenticated;
create policy "liens de suivi: l'expéditeur" on public.tracking_links
  for select to authenticated using (private.is_order_customer(order_id));

create function private.create_tracking_link() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.tracking_links (order_id) values (new.id) on conflict do nothing;
  return null;
end;
$$;
revoke all on function private.create_tracking_link() from public, anon, authenticated;
create trigger orders_create_tracking_link after insert on public.orders
  for each row when (new.kind = 'errand') execute function private.create_tracking_link();

insert into public.tracking_links (order_id)
select id from public.orders where kind = 'errand' and status not in ('delivered', 'failed', 'cancelled');

-- Lien envoyé à la mauvaise personne : l'ancien ne marche plus
create function public.renew_tracking_link(p_order_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_token text;
begin
  update public.tracking_links l
  set token = replace(gen_random_uuid()::text, '-', ''), created_at = now()
  from public.orders o
  where l.order_id = p_order_id and o.id = l.order_id and o.customer_id = auth.uid()
    and o.status not in ('delivered', 'failed', 'cancelled')
  returning l.token into v_token;
  if v_token is null then
    raise exception 'Commande introuvable';
  end if;
  return v_token;
end;
$$;
revoke all on function public.renew_tracking_link(uuid) from public, anon;
grant execute on function public.renew_tracking_link(uuid) to authenticated;

-- Ce que voit la personne qui a le lien ; null si le lien est faux ou fini depuis 24 h.
-- La position du livreur n'est donnée qu'une fois le colis en main, et l'adresse jamais :
-- seulement la distance qui reste.
create function public.track_parcel(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'status', o.status,
    'scheduled_for', o.scheduled_for,
    'sender', nullif(split_part(trim(c.full_name), ' ', 1), ''),
    'driver', case when o.driver_id is not null then nullif(split_part(trim(p.full_name), ' ', 1), '') end,
    'vehicle', case when o.driver_id is not null then d.vehicle_type end,
    'position', case when o.status = 'picked_up' and t.order_id is not null then jsonb_build_object(
      'lat', t.lat, 'lng', t.lng, 'accuracy_m', t.accuracy_m, 'updated_at', t.updated_at) end,
    'km_left', case when o.status = 'picked_up' and t.order_id is not null then
      round(private.delivery_km(t.lat, t.lng, o.delivery_lat, o.delivery_lng)::numeric, 1) end
  )
  from public.tracking_links l
  join public.orders o on o.id = l.order_id
  join public.profiles c on c.id = o.customer_id
  left join public.profiles p on p.id = o.driver_id
  left join public.driver_profiles d on d.id = o.driver_id
  left join public.order_tracking t on t.order_id = o.id and t.driver_id = o.driver_id
  where l.token = p_token
    and coalesce(o.delivered_at, o.cancelled_at, 'infinity') > now() - interval '24 hours';
$$;
revoke all on function public.track_parcel(text) from public;
grant execute on function public.track_parcel(text) to anon, authenticated;
