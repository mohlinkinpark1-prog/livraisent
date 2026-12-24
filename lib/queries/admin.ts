import { REPLY_WINDOW_MS } from '@/lib/whatsapp-webhook'
import type { SupabaseClient } from '@supabase/supabase-js'
import { allRows } from '@/lib/queries/all-rows'
import { dashboardSince, summarizeDashboard, type Dashboard, type DashOrder } from '@/lib/admin/dashboard'
import { DRIVER_DOCS_BUCKET, documentPath, requiredDocuments, type DocumentType } from '@/lib/driver/documents'
import type { OrderStatus, Role } from '@/lib/types'

export type AdminShop = {
  id: string
  name: string
  address: string
  phone: string | null
  is_open: boolean
  is_active: boolean
  owner_id: string
  owner: { full_name: string; is_active: boolean } | null
}

export type AdminDriver = {
  id: string
  vehicle_type: string
  is_active: boolean
  is_online: boolean
  last_seen_at: string | null
  verification_status: string
  profile: { full_name: string; phone: string | null; is_active: boolean } | null
}

export type AdminOrder = {
  id: string
  status: OrderStatus
  total_dzd: number
  delivery_fee_dzd: number
  delivery_address: string
  created_at: string
  customer_id: string
  /** Client pas encore confirmé par WhatsApp (0029, 0030). */
  needs_confirmation?: boolean
  shop: { name: string } | null
  customer: { full_name: string; phone: string | null } | null
  driver: { full_name: string; phone: string | null } | null
  code: { failed_attempts: number; locked_at: string | null } | null
}

export type Pricing = { suggestedDzd: number; minDzd: number; maxDzd: number; includedKm: number; perKmDzd: number }

const OPEN: OrderStatus[] = ['pending', 'accepted', 'ready', 'assigned', 'picked_up']

/** Toutes les boutiques (RLS : l'admin voit aussi les désactivées). */
export async function getAdminShops(supabase: SupabaseClient): Promise<AdminShop[]> {
  const { data, error } = await supabase
    .from('shops')
    .select('id, name, address, phone, is_open, is_active, owner_id, owner:profiles(full_name, is_active)')
    .order('name')
  if (error) throw new Error(`Impossible de charger les boutiques : ${error.message}`)
  return (data ?? []) as unknown as AdminShop[]
}

/** Tous les livreurs, en ligne d'abord. */
export async function getAdminDrivers(supabase: SupabaseClient): Promise<AdminDriver[]> {
  const { data, error } = await supabase
    .from('driver_profiles')
    .select('id, vehicle_type, is_active, is_online, last_seen_at, verification_status, profile:profiles!driver_profiles_id_fkey(full_name, phone, is_active)')
    .order('is_online', { ascending: false })
  if (error) throw new Error(`Impossible de charger les livreurs : ${error.message}`)
  return (data ?? []) as unknown as AdminDriver[]
}

/** Commandes en cours, les plus anciennes d'abord. */
export async function getAdminOpenOrders(supabase: SupabaseClient): Promise<AdminOrder[]> {
  const { data, error } = await supabase
    .from('orders')
    .select(
      'id, status, total_dzd, delivery_fee_dzd, delivery_address, created_at, customer_id, needs_confirmation, shop:shops(name), customer:profiles!orders_customer_id_fkey(full_name, phone), driver:profiles!orders_driver_id_fkey(full_name, phone), code:delivery_codes(failed_attempts, locked_at)',
    )
    .in('status', OPEN)
    .order('created_at', { ascending: true })
    .limit(200)
  if (error) throw new Error(`Impossible de charger les commandes : ${error.message}`)
  return (data ?? []) as unknown as AdminOrder[]
}

/** Clients à confirmer : un par client, avec toutes ses commandes en cours. */
export function unconfirmedClients(orders: AdminOrder[]): AdminOrder[][] {
  const by = new Map<string, AdminOrder[]>()
  for (const o of orders) {
    if (!o.needs_confirmation || o.status === 'picked_up') continue
    by.set(o.customer_id, [...(by.get(o.customer_id) ?? []), o])
  }
  return [...by.values()]
}

/** Réglages de prix (lecture publique de platform_settings). */
export async function getPricing(supabase: SupabaseClient): Promise<Pricing> {
  const { data, error } = await supabase
    .from('platform_settings')
    .select('key, value')
    .in('key', ['delivery_fee_dzd', 'delivery_fee_min_dzd', 'delivery_fee_max_dzd', 'delivery_fee_included_km', 'delivery_fee_per_km_dzd'])
  if (error) throw new Error(`Impossible de charger les réglages : ${error.message}`)
  const v = new Map((data as Array<{ key: string; value: string }>).map((r) => [r.key, Number(r.value)]))
  return {
    suggestedDzd: v.get('delivery_fee_dzd') ?? 200,
    minDzd: v.get('delivery_fee_min_dzd') ?? 100,
    maxDzd: v.get('delivery_fee_max_dzd') ?? 3000,
    includedKm: v.get('delivery_fee_included_km') ?? 0,
    perKmDzd: v.get('delivery_fee_per_km_dzd') ?? 0,
  }
}

export type DriverReview = {
  id: string
  vehicle_type: string
  plate_number: string | null
  documents_submitted_at: string | null
  profile: { full_name: string; phone: string | null } | null
  /** Liens temporaires (10 min) vers les photos privées ; null si le document manque. */
  documents: { type: DocumentType; url: string | null }[]
}

const SIGNED_URL_SECONDS = 600

/** Livreurs dont les documents attendent une validation, les plus anciens d'abord. */
export async function getPendingDriverReviews(supabase: SupabaseClient): Promise<DriverReview[]> {
  const { data, error } = await supabase
    .from('driver_profiles')
    .select('id, vehicle_type, plate_number, documents_submitted_at, profile:profiles!driver_profiles_id_fkey(full_name, phone)')
    .eq('verification_status', 'pending')
    .order('documents_submitted_at')
  if (error) throw new Error(`Impossible de charger les vérifications : ${error.message}`)
  const rows = (data ?? []) as unknown as Omit<DriverReview, 'documents'>[]
  return Promise.all(
    rows.map(async (row) => {
      const types = requiredDocuments(row.vehicle_type)
      const { data: signed } = await supabase.storage
        .from(DRIVER_DOCS_BUCKET)
        .createSignedUrls(types.map((t) => documentPath(row.id, t)), SIGNED_URL_SECONDS)
      const documents = types.map((type, i) => ({ type, url: signed?.[i]?.signedUrl ?? null }))
      return { ...row, documents }
    }),
  )
}

/** Commandes et inscriptions des 30 derniers jours (RLS : admin). */
export async function getAdminDashboard(supabase: SupabaseClient, now: Date): Promise<Dashboard> {
  const since = dashboardSince(now)
  const [orders, users, recharges] = await Promise.all([
    allRows<DashOrder>((from, to) =>
      supabase
        .from('orders')
        .select('status, kind, created_at, total_dzd, shop_id, driver_id, shop:shops(name)')
        .gte('created_at', since)
        .order('created_at')
        .order('id')
        .range(from, to),
    ),
    supabase.from('profiles').select('id', { count: 'exact', head: true }).gte('created_at', since),
    allRows<{ amount_dzd: number | null }>((from, to) =>
      supabase.from('points_entries').select('amount_dzd').eq('kind', 'recharge').gte('created_at', since).order('created_at').order('id').range(from, to),
    ),
  ])
  const rechargesDzd = recharges.data.reduce((s, r) => s + (r.amount_dzd ?? 0), 0)
  return summarizeDashboard(orders.data, users.count ?? 0, now, rechargesDzd)
}

export type AdminReport = {
  id: string
  order_id: string | null
  category: string
  message: string
  created_at: string
  reporter: { full_name: string | null; role: string } | null
}

/** Signalements à traiter, les plus anciens d'abord (RLS : admin). */
export async function getOpenReports(supabase: SupabaseClient): Promise<AdminReport[]> {
  const { data } = await supabase
    .from('reports')
    .select('id, order_id, category, message, created_at, reporter:profiles(full_name, role)')
    .eq('status', 'open')
    .order('created_at', { ascending: true })
    .limit(100)
  return (data ?? []) as unknown as AdminReport[]
}

export type AdminAccount = {
  id: string
  role: Role
  full_name: string
  phone: string | null
  email: string | null
  /** A commandé sans créer de compte. */
  is_guest: boolean
  is_active: boolean
  phone_confirmed: boolean
  created_at: string
  orders_count: number
  open_orders: number
}

export const ACCOUNTS_PER_PAGE = 50

/** Tous les comptes, les plus récents d'abord ; recherche par nom, téléphone, e-mail ou boutique. */
export async function searchAccounts(
  supabase: SupabaseClient,
  { search, role, page }: { search: string; role: Role | null; page: number },
): Promise<{ accounts: AdminAccount[]; total: number }> {
  const { data, error } = await supabase.rpc('admin_list_accounts', {
    p_search: search || null,
    p_role: role,
    p_offset: (page - 1) * ACCOUNTS_PER_PAGE,
  })
  if (error) throw new Error(`Impossible de charger les comptes : ${error.message}`)
  const rows = (data ?? []) as Array<AdminAccount & { total: number }>
  return { accounts: rows, total: rows[0]?.total ?? 0 }
}

export async function getAdminAccount(supabase: SupabaseClient, id: string): Promise<AdminAccount | null> {
  const { data, error } = await supabase.rpc('admin_list_accounts', { p_id: id })
  if (error) throw new Error(`Impossible de charger le compte : ${error.message}`)
  return ((data ?? []) as AdminAccount[])[0] ?? null
}

export type WhatsappThread = {
  /** Numéro au format 213…, absent si la personne le cache. */
  phone: string | null
  name: string | null
  /** Du plus ancien au plus récent. */
  messages: Array<{ id: string; body: string; sent_at: string; outgoing: boolean }>
  /** Moins de 24 h depuis son dernier message. */
  canReply: boolean
}

type WhatsappRow = { id: string; phone: string | null; user_id: string | null; name: string | null; body: string; sent_at: string; outgoing: boolean }

/** Regroupe par personne des messages triés du plus récent au plus ancien. */
export function groupWhatsapp(rows: WhatsappRow[], now = Date.now()): WhatsappThread[] {
  const threads = new Map<string, WhatsappThread>()
  for (const { id, phone, user_id, name, body, sent_at, outgoing } of rows) {
    const key = phone ?? user_id ?? id
    const thread = threads.get(key) ?? { phone, name, messages: [], canReply: false }
    thread.messages.unshift({ id, body, sent_at, outgoing })
    if (!outgoing && (phone || user_id) && now - Date.parse(sent_at) < REPLY_WINDOW_MS) thread.canReply = true
    threads.set(key, thread)
  }
  return [...threads.values()]
}

/** Messages WhatsApp à traiter, ou déjà traités (RLS : admin). */
export async function getWhatsappThreads(supabase: SupabaseClient, handled: boolean): Promise<WhatsappThread[]> {
  const query = supabase.from('whatsapp_messages').select('id, phone, user_id, name, body, sent_at, outgoing').order('sent_at', { ascending: false }).limit(200)
  const { data, error } = await (handled ? query.not('handled_at', 'is', null) : query.is('handled_at', null))
  if (error) throw new Error(`Impossible de charger les messages : ${error.message}`)
  return groupWhatsapp((data ?? []) as WhatsappRow[])
}
