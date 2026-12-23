import { z } from 'zod'
import { CATEGORY_SLUGS } from '@/lib/shop/categories'

export type ShopSettingsInput = {
  name: string
  description?: string
  address: string
  lat: number
  lng: number
  phone: string
  category?: string
}

export const name = z
  .string({ error: 'Le nom est obligatoire' })
  .trim()
  .min(1, { error: 'Le nom est obligatoire' })
  .max(120, { error: 'Nom trop long (120 caractères maximum)' })
export const description = z.string().trim().max(500, { error: 'Description trop longue (500 caractères maximum)' }).optional()
export const phone = z.string().trim().regex(/^0[5-7][0-9]{8}$/, { error: 'Numéro de téléphone invalide (ex. 0555123456)' })
export const address = z.string().trim().min(1, { error: 'Choisissez l’adresse de la boutique' }).max(300)
export const lat = z.number({ error: 'Position de la boutique invalide' }).min(-90, { error: 'Position de la boutique invalide' }).max(90, { error: 'Position de la boutique invalide' })
export const lng = z.number({ error: 'Position de la boutique invalide' }).min(-180, { error: 'Position de la boutique invalide' }).max(180, { error: 'Position de la boutique invalide' })

/** Réglages d'une boutique : mêmes règles pour la boutique et pour l'admin. */
export const shopSettingsSchema = z.object({
  name,
  description,
  address,
  lat,
  lng,
  phone,
  category: z.enum(CATEGORY_SLUGS, { error: 'Catégorie inconnue' }).optional(),
})
