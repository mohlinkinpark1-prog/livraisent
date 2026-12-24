import { describe, expect, it } from 'vitest'
import { describeLog, type LogEntry } from '@/lib/admin/journal'

const entry = (e: Partial<LogEntry>): LogEntry => ({
  id: 1, action: 'update', target: 'profiles', target_id: 'x', account_id: null, label: null, changes: {}, created_at: '2026-12-24T10:00:00Z', admin: null, ...e,
})

describe('journal de l’admin', () => {
  it.each([
    [{ target: 'profiles', label: 'Amine', changes: { full_name: ['Amin', 'Amine'], phone: [null, '0550'] } }, 'Compte corrigé : Amine', ['Nom : Amin → Amine', 'Téléphone : 0550']],
    [{ target: 'profiles', label: 'Amine', changes: { is_active: [true, false] } }, 'Compte désactivé : Amine', []],
    [{ target: 'profiles', action: 'delete', changes: { role: ['client', null] } }, 'Compte supprimé', ['Rôle : client']],
    [{ target: 'profiles', changes: { is_active: [], phone: [] } }, 'Compte corrigé : compte supprimé', []],
    [{ target: 'platform_settings', label: 'delivery_fee_per_km_dzd', changes: { value: ['30', '40'] } }, 'Réglage changé : Prix par km (DA)', ['30 → 40']],
    [{ target: 'orders', label: '2222', changes: { status: ['ready', 'cancelled'], cancel_reason: [null, 'Rupture'] } }, 'Commande annulée : 2222', ['Motif : Rupture']],
    [{ target: 'orders', label: '2222', changes: { shop_paid_at: [null, '2026-12-24'] } }, 'Argent remis à la boutique, commande 2222', []],
    [{ target: 'points_entries', action: 'create', label: 'A', changes: { kind: [null, 'recharge'], points: [null, 100], note: [null, null] } }, 'Recharge de points : A', ['Points : 100']],
    [{ target: 'promo_codes', label: 'BIENVENUE', changes: { is_active: [true, false] } }, 'Code promo arrêté : BIENVENUE', []],
  ] as Array<[Partial<LogEntry>, string, string[]]>)('%#', (e, title, details) => {
    expect(describeLog(entry(e))).toEqual({ title, details })
  })
})
