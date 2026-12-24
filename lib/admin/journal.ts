/** Journal de l'admin (migration 0038), mis en phrases pour l'écran. */
export type LogEntry = {
  id: number
  action: 'create' | 'update' | 'delete'
  target: string
  target_id: string
  account_id: string | null
  label: string | null
  /** Colonne → [avant, après] ; vide si la personne a supprimé son compte. */
  changes: Record<string, [unknown, unknown] | []>
  created_at: string
  admin: { full_name: string } | null
}

export type LogText = { title: string; details: string[] }

const FIELDS: Record<string, string> = {
  full_name: 'Nom',
  phone: 'Téléphone',
  role: 'Rôle',
  name: 'Nom',
  description: 'Description',
  category: 'Type',
  address: 'Adresse',
  vehicle_type: 'Véhicule',
  plate_number: 'Plaque',
  verification_note: 'Motif',
  note: 'Note',
  cancel_reason: 'Motif',
  amount_dzd: 'Montant (DA)',
  points: 'Points',
  discount_dzd: 'Réduction (DA)',
  max_uses: 'Utilisations maximum',
}

const SETTINGS: Record<string, string> = {
  delivery_fee_dzd: 'Prix de départ (DA)',
  delivery_fee_min_dzd: 'Prix minimum (DA)',
  delivery_fee_max_dzd: 'Prix maximum (DA)',
  delivery_fee_included_km: 'Km compris',
  delivery_fee_per_km_dzd: 'Prix par km (DA)',
  points_payment_info: 'Où payer les recharges',
}

const show = (v: unknown) => (v === null || v === undefined || v === '' ? 'vide' : String(v))
const day = (v: unknown) => new Date(String(v)).toLocaleDateString('fr-FR', { dateStyle: 'medium', timeZone: 'Africa/Algiers' })

function title(e: LogEntry, after: (field: string) => unknown): string {
  const who = e.label ?? 'compte supprimé'
  switch (e.target) {
    case 'profiles':
      if (e.action === 'delete') return 'Compte supprimé'
      if ('is_active' in e.changes && e.changes.is_active.length > 0) return `${after('is_active') ? 'Compte réactivé' : 'Compte désactivé'} : ${who}`
      return `Compte corrigé : ${who}`
    case 'shops':
      return `Boutique corrigée : ${who}`
    case 'driver_profiles':
      if (after('verification_status') === 'approved') return `Livreur validé : ${who}`
      if (after('verification_status') === 'rejected') return `Livreur refusé : ${who}`
      return `Véhicule corrigé : ${who}`
    case 'platform_settings':
      return `Réglage changé : ${SETTINGS[e.label ?? ''] ?? e.label}`
    case 'orders':
      if (after('shop_paid_at')) return `Argent remis à la boutique, commande ${e.label}`
      return after('status') === 'cancelled' ? `Commande annulée : ${e.label}` : `Commande modifiée : ${e.label}`
    case 'delivery_codes':
      return `Code de livraison débloqué, commande ${e.label}`
    case 'reports':
      return 'Signalement traité'
    case 'points_entries':
      return `${after('kind') === 'recharge' ? 'Recharge de points' : 'Correction de points'} : ${who}`
    case 'points_accounts':
      return `Essai gratuit prolongé : ${who}`
    case 'recharge_requests':
      return `Recharge refusée : ${who}`
    case 'client_confirmations':
      return `Client confirmé : ${who}`
    case 'promo_codes':
      if (e.action === 'create') return `Code promo créé : ${e.label}`
      return `${after('is_active') ? 'Code promo relancé' : 'Code promo arrêté'} : ${e.label}`
    default:
      return `${e.target} : ${who}`
  }
}

export function describeLog(e: LogEntry): LogText {
  const after = (field: string) => e.changes[field]?.[1]
  const details: string[] = []
  for (const [field, change] of Object.entries(e.changes)) {
    if (change.length === 0) continue
    const [before, now] = change
    if (field === 'value') details.push(`${show(before)} → ${show(now)}`)
    else if (field === 'trial_ends_at') details.push(`Fin de l’essai : ${day(before)} → ${day(now)}`)
    else if (field === 'lat') details.push('Position sur la carte changée')
    else if (FIELDS[field] && (now !== null || before !== null)) {
      if (e.action === 'delete') details.push(`${FIELDS[field]} : ${show(before)}`)
      else if (e.action === 'create' || before === null) details.push(`${FIELDS[field]} : ${show(now)}`)
      else details.push(`${FIELDS[field]} : ${show(before)} → ${show(now)}`)
    }
  }
  if ('lng' in e.changes && !('lat' in e.changes)) details.push('Position sur la carte changée')
  return { title: title(e, after), details }
}
