import type { BrowserContext } from '@playwright/test'
import { sessionCookie } from './stack/jwt.mjs'

export const USERS = {
  client: '00000000-0000-4000-8000-00000000c001',
  boutique: '00000000-0000-4000-8000-00000000b001',
  /** Boulangerie Ennour : a une commande en attente (ORDERS.pending). */
  boulangerie: '00000000-0000-4000-8000-00000000b002',
  /** Phone Store : essai terminé, aucun point. */
  telephonie: '00000000-0000-4000-8000-00000000b003',
  /** Lina, sans compte, pas encore confirmée par WhatsApp. */
  invite: '00000000-0000-4000-8000-00000000c002',
  livreur2: '00000000-0000-4000-8000-00000000d002',
  /** Farid : porte le colis ORDERS.parcel. */
  livreur3: '00000000-0000-4000-8000-00000000d003',
  livreur: '00000000-0000-4000-8000-00000000d001',
  admin: '00000000-0000-4000-8000-00000000a001',
} as const

export const ORDERS = {
  picked_up: '22222222-0000-4000-8000-000000000001',
  pending: '22222222-0000-4000-8000-000000000002',
  delivered: '22222222-0000-4000-8000-000000000003',
  accepted: '22222222-0000-4000-8000-000000000004',
  /** En attente, annulée par le client pendant les tests. */
  cancellable: '22222222-0000-4000-8000-000000000005',
  /** Prête, sans livreur. */
  ready: '22222222-0000-4000-8000-000000000006',
  /** Course avec achats de l'invité, prise par livreur2. */
  unconfirmed: '22222222-0000-4000-8000-000000000007',
  /** Colis d'Amine, récupéré par livreur3. */
  parcel: '22222222-0000-4000-8000-000000000008',
} as const

/** Lien de suivi du colis ORDERS.parcel. */
export const TRACKING_TOKEN = '0123456789abcdef0123456789abcdef'
export const SHOP = '11111111-0000-4000-8000-000000000001'

/** Connecte le contexte comme le compte de test donné. */
export async function loginAs(context: BrowserContext, role: keyof typeof USERS) {
  await context.addCookies([
    { name: 'sb-localhost-auth-token', value: sessionCookie(USERS[role]) as string, url: 'http://localhost:3200' },
  ])
}

export async function setLanguage(context: BrowserContext, lang: 'fr' | 'ar') {
  await context.addCookies([{ name: 'lang', value: lang, url: 'http://localhost:3200' }])
}
