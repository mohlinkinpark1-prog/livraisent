-- Livraisent : suivi en direct (Supabase Realtime, postgres_changes).
-- Chaque abonné ne reçoit que les lignes que sa RLS lui laisse lire :
-- le client, la boutique, le livreur de la commande, l'admin.
alter publication supabase_realtime add table public.orders, public.order_tracking;
