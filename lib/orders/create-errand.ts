'use server'

import { z } from 'zod'
import { notifyLater } from '@/lib/notifications/later'
import { attachPlace, placeSchema } from '@/lib/orders/attach-place'
import type { Place } from '@/lib/orders/place'
import { createServerSupabase } from '@/lib/supabase/server'

export type CreateErrandInput = {
  pickup: { address: string; lat: number; lng: number }
  dropoff: { address: string; lat: number; lng: number }
  description: string
  deliveryFeeDzd: number
  pickupPhone: string
  recipientPhone: string
  notes?: string
  /** Repère et photo de la porte, vus par le seul livreur de la course. */
  place?: Place
  /** Budget maximum pour des achats que le livreur avance (facultatif). */
  purchaseBudgetDzd?: number
  /** Numéro du client s'il n'en a pas encore dans son profil : confirmé ensuite par WhatsApp. */
  whatsappPhone?: string
  /** Heure choisie (ISO) pour une course programmée ; absente = tout de suite. */
  scheduledFor?: string
  promoCode?: string
}

/** Le livreur doit pouvoir appeler au départ et à l'arrivée : numéros obligatoires. */
const phone = (who: string) =>
  z
    .string({ error: `Téléphone ${who} obligatoire (ex. 0555123456)` })
    .trim()
    .regex(/^0[5-7][0-9]{8}$/, { error: `Téléphone ${who} obligatoire (ex. 0555123456)` })
const place = (what: string) =>
  z.object({
    address: z.string().trim().min(1, { error: `Choisissez l’adresse ${what}` }).max(300),
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
  })

const schema = z.object({
  pickup: place('de départ'),
  dropoff: place('de livraison'),
  description: z.string().trim().min(1, { error: 'Décrivez ce qu’il faut livrer' }).max(300, { error: 'Description trop longue (300 caractères maximum)' }),
  deliveryFeeDzd: z.int({ error: 'Prix de livraison invalide' }).min(1, { error: 'Prix de livraison invalide' }),
  pickupPhone: phone('au départ'),
  recipientPhone: phone('du destinataire'),
  notes: z.string().trim().max(500, { error: 'Indications trop longues (500 caractères maximum)' }).optional(),
  place: placeSchema.optional(),
  purchaseBudgetDzd: z.int({ error: 'Budget d’achat invalide' }).min(1, { error: 'Budget d’achat invalide' }).optional(),
  whatsappPhone: z.string().trim().regex(/^0[5-7][0-9]{8}$/, { error: 'Votre numéro WhatsApp est obligatoire (ex. 0555123456)' }).optional(),
  scheduledFor: z.iso.datetime({ offset: true, error: 'Choisissez la date et l’heure' }).optional(),
  promoCode: z.string().max(40, { error: 'Code promo inconnu' }).optional(),
})

/** Erreurs métier levées par create_errand (raise exception) : déjà en français. */
const BUSINESS_ERROR = 'P0001'

/** Crée une livraison libre (sans boutique) : proposée aux livreurs tout de suite ou à l'heure choisie. */
export async function createErrand(input: CreateErrandInput): Promise<{ orderId: string } | { error: string }> {
  const parsed = schema.safeParse(input)
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Demande invalide' }
  const d = parsed.data

  const supabase = await createServerSupabase()
  const { data: auth } = await supabase.auth.getClaims()
  if (!auth?.claims?.sub) return { error: 'Connectez-vous pour envoyer un colis' }

  if (d.whatsappPhone) {
    // Seulement s'il manque : un numéro déjà enregistré n'est jamais remplacé ici
    const { error: phoneError } = await supabase.from('profiles').update({ phone: d.whatsappPhone }).eq('id', auth.claims.sub).is('phone', null)
    if (phoneError) return { error: 'La demande n’a pas pu être envoyée, réessayez' }
  }

  const { data, error } = await supabase.rpc(d.promoCode ? 'create_errand_with_promo' : 'create_errand', {
    ...(d.promoCode && { p_promo_code: d.promoCode }),
    p_pickup_address: d.pickup.address,
    p_pickup_lat: d.pickup.lat,
    p_pickup_lng: d.pickup.lng,
    p_address: d.dropoff.address,
    p_lat: d.dropoff.lat,
    p_lng: d.dropoff.lng,
    p_description: d.description,
    p_delivery_fee_dzd: d.deliveryFeeDzd,
    p_pickup_phone: d.pickupPhone,
    p_recipient_phone: d.recipientPhone,
    p_notes: d.notes || null,
    p_purchase_budget_dzd: d.purchaseBudgetDzd ?? null,
    p_scheduled_for: d.scheduledFor ?? null,
  })
  if (error) {
    return { error: error.code === BUSINESS_ERROR ? error.message : 'La demande n’a pas pu être envoyée, réessayez' }
  }
  const orderId = (data as { id: string }).id
  await attachPlace(supabase, orderId, parsed.data.place)
  // Course programmée : les livreurs sont prévenus à son ouverture (tâche planifiée)
  if (!d.scheduledFor) notifyLater('ready', orderId)
  return { orderId }
}
