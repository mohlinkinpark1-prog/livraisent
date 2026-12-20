-- Livraisent : schéma initial
-- Montants en dinars algériens entiers (suffixe _dzd), jamais de centimes.

create type user_role as enum ('client', 'boutique', 'livreur', 'admin');
create type order_status as enum (
  'pending', 'accepted', 'ready', 'assigned', 'picked_up', 'delivered', 'failed', 'cancelled'
);

-- Mise à jour automatique de updated_at
create function set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Réglages de la plateforme (source de vérité des frais et règles)
-- ---------------------------------------------------------------------------
create table platform_settings (
  key text primary key,
  value text not null
);

insert into platform_settings (key, value) values
  ('delivery_fee_dzd', '200'),          -- frais de livraison en DA
  ('platform_commission_pct', '0'),     -- commission plateforme (0 % au lancement)
  ('delivery_code_max_attempts', '5');  -- essais de code avant blocage

-- ---------------------------------------------------------------------------
-- Profils (1 ligne par compte auth.users, créée par trigger en tâche 3)
-- ---------------------------------------------------------------------------
create table profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role user_role not null default 'client',
  full_name text not null default '',
  phone text check (phone is null or phone ~ '^0[5-7][0-9]{8}$'),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Boutiques et produits
-- ---------------------------------------------------------------------------
create table shops (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references profiles (id) on delete cascade, -- une boutique par compte
  name text not null check (length(trim(name)) > 0),
  description text,
  address text not null,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  phone text check (phone is null or phone ~ '^0[5-7][0-9]{8}$'),
  is_open boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger shops_updated_at before update on shops
  for each row execute function set_updated_at();

create table products (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  description text,
  price_dzd integer not null check (price_dzd > 0),
  image_url text,
  is_available boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index products_shop_id_idx on products (shop_id);
create trigger products_updated_at before update on products
  for each row execute function set_updated_at();

-- ---------------------------------------------------------------------------
-- Livreurs
-- ---------------------------------------------------------------------------
create table driver_profiles (
  id uuid primary key references profiles (id) on delete cascade,
  vehicle_type text not null check (vehicle_type in ('vélo', 'moto', 'scooter', 'voiture')),
  is_active boolean not null default true,
  is_online boolean not null default false,
  current_lat double precision check (current_lat between -90 and 90),
  current_lng double precision check (current_lng between -180 and 180),
  last_seen_at timestamptz,
  created_at timestamptz not null default now()
);
create index driver_profiles_online_idx on driver_profiles (is_online) where is_online;

-- ---------------------------------------------------------------------------
-- Commandes
-- ---------------------------------------------------------------------------
create table orders (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references profiles (id),
  shop_id uuid not null references shops (id),
  driver_id uuid references profiles (id),
  status order_status not null default 'pending',

  subtotal_dzd integer not null check (subtotal_dzd >= 0),
  delivery_fee_dzd integer not null check (delivery_fee_dzd >= 0),
  total_dzd integer not null,
  -- partage figé à la création (voir lib/orders/split.ts)
  shop_amount_dzd integer not null check (shop_amount_dzd >= 0),
  driver_amount_dzd integer not null check (driver_amount_dzd >= 0),
  platform_amount_dzd integer not null check (platform_amount_dzd >= 0),
  cash_received_dzd integer check (cash_received_dzd >= 0),

  delivery_address text not null,
  delivery_lat double precision not null check (delivery_lat between -90 and 90),
  delivery_lng double precision not null check (delivery_lng between -180 and 180),
  notes text,

  cancel_reason text,
  cancelled_by user_role,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  accepted_at timestamptz,
  ready_at timestamptz,
  assigned_at timestamptz,
  picked_up_at timestamptz,
  delivered_at timestamptz,
  cancelled_at timestamptz,

  constraint orders_total_check check (total_dzd = subtotal_dzd + delivery_fee_dzd),
  constraint orders_split_check check (
    shop_amount_dzd + driver_amount_dzd + platform_amount_dzd = total_dzd
  ),
  constraint orders_driver_check check (
    status in ('pending', 'accepted', 'ready', 'cancelled') or driver_id is not null
  )
);
create index orders_customer_id_idx on orders (customer_id);
create index orders_shop_id_idx on orders (shop_id);
create index orders_driver_id_idx on orders (driver_id);
create index orders_open_courses_idx on orders (status) where driver_id is null;
create trigger orders_updated_at before update on orders
  for each row execute function set_updated_at();

create table order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders (id) on delete cascade,
  product_id uuid references products (id) on delete set null,
  product_name text not null,                       -- instantané au moment de la commande
  unit_price_dzd integer not null check (unit_price_dzd > 0),
  quantity integer not null check (quantity >= 1),
  line_total_dzd integer generated always as (unit_price_dzd * quantity) stored
);
create index order_items_order_id_idx on order_items (order_id);

-- Code de livraison : jamais lisible par le livreur
create table delivery_codes (
  order_id uuid primary key references orders (id) on delete cascade,
  code text not null check (code ~ '^\d{4}$'),
  failed_attempts integer not null default 0 check (failed_attempts >= 0),
  locked_at timestamptz                              -- non nul = bloqué (déblocage admin)
);

-- Propositions de course à des livreurs (notifications ciblées)
create table order_offers (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders (id) on delete cascade,
  driver_id uuid not null references profiles (id) on delete cascade,
  status text not null default 'offered' check (status in ('offered', 'accepted', 'declined', 'expired')),
  created_at timestamptz not null default now(),
  unique (order_id, driver_id)
);
create index order_offers_driver_id_idx on order_offers (driver_id);

-- Dernière position connue du livreur pour une course
create table order_tracking (
  order_id uuid primary key references orders (id) on delete cascade,
  driver_id uuid not null references profiles (id),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  updated_at timestamptz not null default now()
);

-- Abonnements Web Push (remplis en tâche 15)
create table push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles (id) on delete cascade,
  endpoint text not null unique,
  keys jsonb not null,
  created_at timestamptz not null default now()
);
create index push_subscriptions_user_id_idx on push_subscriptions (user_id);
