-- La boutique a 30 minutes pour accepter une commande, sinon elle est annulée
-- et le client peut commander ailleurs (demande de Momo, 24/12/2026).

insert into public.platform_settings (key, value) values ('shop_answer_minutes', '30');

alter table public.order_timeout_events drop constraint order_timeout_events_kind_check;
alter table public.order_timeout_events add constraint order_timeout_events_kind_check
  check (kind in ('ready', 'reminder', 'expired', 'no_answer'));

-- Une boutique a peu de commandes en attente : la recherche de chaque minute reste rapide
create index orders_pending_created_at_idx on public.orders (created_at) where status = 'pending';

create or replace function private.process_order_timeouts() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_remind interval := make_interval(mins => coalesce((select value::int from public.platform_settings where key = 'course_reminder_minutes'), 10));
  v_expire interval := make_interval(mins => coalesce((select value::int from public.platform_settings where key = 'course_expire_minutes'), 30));
  v_answer interval := make_interval(mins => coalesce((select value::int from public.platform_settings where key = 'shop_answer_minutes'), 30));
begin
  with opened as (
    update public.orders
    set scheduled_opened_at = now()
    where status = 'ready' and driver_id is null and scheduled_for is not null
      and scheduled_opened_at is null and ready_at <= now()
    returning id
  )
  insert into public.order_timeout_events (order_id, kind)
  select id, 'ready' from opened;

  with expired as (
    update public.orders
    set status = 'cancelled',
        cancelled_at = now(),
        cancel_reason = 'Aucun livreur n''a pris la course à temps'
    where status = 'ready' and driver_id is null
      and coalesce(ready_at, created_at) < now() - v_expire
    returning id
  )
  insert into public.order_timeout_events (order_id, kind)
  select id, 'expired' from expired;

  with reminded as (
    update public.orders
    set renotified_at = now()
    where status = 'ready' and driver_id is null and renotified_at is null
      and coalesce(ready_at, created_at) < now() - v_remind
    returning id
  )
  insert into public.order_timeout_events (order_id, kind)
  select id, 'reminder' from reminded;

  -- La boutique n'a pas répondu : le client n'attend plus (0066)
  with unanswered as (
    update public.orders
    set status = 'cancelled',
        cancelled_at = now(),
        cancel_reason = 'La boutique n''a pas répondu à temps'
    where status = 'pending' and created_at < now() - v_answer
    returning id
  )
  insert into public.order_timeout_events (order_id, kind)
  select id, 'no_answer' from unanswered;
end;
$$;
revoke all on function private.process_order_timeouts() from public, anon, authenticated;
