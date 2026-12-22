-- 0026 : sortir d'une commande bloquée, avis anonymes pour les livreurs,
-- types de boutiques supplémentaires (demandes de Momo, 22/12/2026).

-- ---------------------------------------------------------------------------
-- 1. Commandes bloquées. Jusqu'ici un livreur qui avait pris une course ne
--    pouvait que la livrer : client absent, panne ou erreur, elle restait « en
--    cours » pour toujours et l'empêchait d'en prendre une autre.
-- ---------------------------------------------------------------------------

-- Avant la récupération : la course repart aux autres livreurs, au même prix.
create function public.driver_release_order(p_order_id uuid) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  v_order public.orders := private.lock_driver_order(p_order_id);
begin
  if v_order.status <> 'assigned' then
    raise exception 'La commande est déjà récupérée : livrez-la ou signalez un problème';
  end if;
  if v_order.purchase_amount_dzd is not null then
    raise exception 'Les achats sont déjà faits : livrez-les ou signalez un problème';
  end if;

  -- La position et les messages appartiennent au livreur qui part ; laissée en
  -- place, sa position empêcherait le suivant d'envoyer la sienne (RLS).
  delete from public.order_tracking where order_id = p_order_id;
  delete from public.order_messages where order_id = p_order_id;

  update public.orders
  set status = 'ready', driver_id = null, assigned_at = null,
      ready_at = now(), renotified_at = null -- le délai de 30 min repart
  where id = p_order_id
  returning * into v_order;
  return v_order;
end;
$$;

-- Course prise : la livraison ne peut pas se faire (client absent, adresse
-- introuvable, panne…). Motif obligatoire, montré au client et à la boutique.
create function public.driver_fail_order(p_order_id uuid, p_reason text) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  v_reason text := trim(coalesce(p_reason, ''));
  v_order public.orders;
begin
  if v_reason = '' then
    raise exception 'Indiquez ce qui s''est passé';
  end if;
  if length(v_reason) > 300 then
    raise exception 'Motif trop long (300 caractères maximum)';
  end if;

  v_order := private.lock_driver_order(p_order_id);
  if v_order.status <> 'picked_up'
     and not (v_order.status = 'assigned' and v_order.purchase_amount_dzd is not null) then
    raise exception 'Cette course ne peut pas être arrêtée à cette étape';
  end if;

  update public.orders
  set status = 'failed', cancel_reason = v_reason, cancelled_by = 'livreur', cancelled_at = now()
  where id = p_order_id
  returning * into v_order;
  return v_order;
end;
$$;

-- Le client annule tant que la boutique n'a pas accepté
create function public.customer_cancel_order(p_order_id uuid) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  v_order public.orders;
begin
  update public.orders
  set status = 'cancelled', cancelled_by = 'client', cancelled_at = now(),
      cancel_reason = 'Annulée par le client'
  where id = p_order_id and customer_id = auth.uid() and kind = 'shop' and status = 'pending'
  returning * into v_order;
  if not found then
    raise exception 'Annulation impossible : la boutique a déjà accepté la commande';
  end if;
  return v_order;
end;
$$;

revoke all on function public.driver_release_order(uuid) from public, anon;
revoke all on function public.driver_fail_order(uuid, text) from public, anon;
revoke all on function public.customer_cancel_order(uuid) from public, anon;
grant execute on function public.driver_release_order(uuid) to authenticated;
grant execute on function public.driver_fail_order(uuid, text) to authenticated;
grant execute on function public.customer_cancel_order(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Avis anonymes. La personne notée lisait la ligne entière, donc l'auteur et
--    la commande. Elle passe maintenant par get_my_reviews : note, commentaire
--    et mois seulement.
-- ---------------------------------------------------------------------------
drop policy "notes: l'auteur, la personne notée, l'admin" on public.ratings;
create policy "notes: l'auteur et l'admin" on public.ratings
  for select to authenticated using (
    rater_id = (select auth.uid())
    or (select private.is_admin())
  );

-- Dans un même mois, l'ordre ne suit pas l'arrivée des avis (il trahirait l'auteur)
create function public.get_my_reviews(p_limit integer default 100)
returns table (stars integer, comment text, month date)
language sql stable security definer set search_path = '' as $$
  select r.stars::int, r.comment, date_trunc('month', r.created_at at time zone 'Africa/Algiers')::date
  from public.ratings r
  where r.ratee_id = auth.uid()
  order by 3 desc, md5(r.id::text)
  limit least(greatest(coalesce(p_limit, 100), 1), 200);
$$;
revoke all on function public.get_my_reviews(integer) from public, anon;
grant execute on function public.get_my_reviews(integer) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Types de boutiques (mêmes slugs que lib/shop/categories.ts)
-- ---------------------------------------------------------------------------
alter table public.shops drop constraint shops_category_check;
alter table public.shops add constraint shops_category_check check (category in (
  'epicerie', 'boulangerie', 'patisserie', 'boucherie', 'poissonnerie', 'fruits-legumes',
  'restaurant', 'cafe', 'pharmacie', 'beaute', 'vetements', 'bijouterie', 'telephonie',
  'informatique', 'electromenager', 'maison', 'quincaillerie', 'librairie', 'jouets', 'sport',
  'fleurs-cadeaux', 'pieces-auto', 'animalerie', 'autre'
));
