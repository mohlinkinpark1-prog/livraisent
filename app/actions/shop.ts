'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { isValidHours, type OpeningHours } from '@/lib/shop/hours'
import { optionsSchema, type OptionGroup } from '@/lib/shop/options'
import { IMAGE_EXTENSIONS as IMAGE_TYPES, MAX_IMAGE_BYTES } from '@/lib/shop/images'
import { address, description, lat, lng, name, phone, shopSettingsSchema, type ShopSettingsInput } from '@/lib/shop/settings'
import { createServerSupabase } from '@/lib/supabase/server'
import { guessCategory } from '@/lib/shop/categories'

type Result = { error?: string }
type Supabase = Awaited<ReturnType<typeof createServerSupabase>>

export type RegisterShopInput = { name: string; address: string; lat: number; lng: number; phone: string }
export type CreateProductInput = { name: string; description?: string; priceDzd: number; image?: File | null }
export type UpdateProductInput = {
  name?: string
  description?: string
  priceDzd?: number
  isAvailable?: boolean
  image?: File | null
}

const BUCKET = 'products'
/** Erreurs métier levées par les fonctions Postgres (raise exception) : déjà en français. */
const BUSINESS_ERROR = 'P0001'

const priceDzd = z
  .number({ error: 'Prix invalide' })
  .int({ error: 'Le prix doit être en dinars entiers' })
  .positive({ error: 'Le prix doit être supérieur à 0 DA' })
  .max(1_000_000, { error: 'Prix trop élevé' })
const productId = z.uuid({ error: 'Produit introuvable' })

const registerSchema = z.object({ name, address, lat, lng, phone })
const createSchema = z.object({ name, description, priceDzd })
const updateSchema = z.object({
  name: name.optional(),
  description,
  priceDzd: priceDzd.optional(),
  isAvailable: z.boolean().optional(),
})

function firstIssue(error: z.ZodError, fallback: string): string {
  return error.issues[0]?.message ?? fallback
}

/** Boutique de l'utilisateur connecté (null si non connecté ou sans boutique). */
async function getOwnShop(supabase: Supabase): Promise<{ id: string } | null> {
  const { data: auth } = await supabase.auth.getClaims()
  const userId = auth?.claims?.sub
  if (!userId) return null
  const { data } = await supabase.from('shops').select('id').eq('owner_id', userId).maybeSingle<{ id: string }>()
  return data ?? null
}

function checkImage(image: File): string | null {
  if (!IMAGE_TYPES[image.type]) return 'Photo refusée : formats acceptés JPEG, PNG ou WebP'
  if (image.size > MAX_IMAGE_BYTES) return 'Photo trop lourde (2 Mo maximum)'
  return null
}

/** Dépose la photo dans « {shop_id}/{uuid}.{ext} » et renvoie son URL publique. */
async function uploadImage(supabase: Supabase, shopId: string, image: File): Promise<{ url: string; path: string } | { error: string }> {
  const path = `${shopId}/${crypto.randomUUID()}.${IMAGE_TYPES[image.type]}`
  const { error } = await supabase.storage.from(BUCKET).upload(path, image, { contentType: image.type, upsert: false })
  if (error) return { error: 'La photo n’a pas pu être envoyée, réessayez' }
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path)
  return { url: data.publicUrl, path }
}

/** Chemin dans le bucket à partir de l'URL publique (null si l'URL vient d'ailleurs). */
function storagePathFromUrl(url: string | null): string | null {
  if (!url) return null
  const marker = `/storage/v1/object/public/${BUCKET}/`
  const i = url.indexOf(marker)
  return i === -1 ? null : decodeURIComponent(url.slice(i + marker.length))
}

async function removeImage(supabase: Supabase, url: string | null) {
  const path = storagePathFromUrl(url)
  if (path) await supabase.storage.from(BUCKET).remove([path]) // au mieux : une photo orpheline n'est pas grave
}

function revalidateCatalog(shopId?: string) {
  revalidatePath('/boutique', 'layout')
  if (shopId) revalidatePath(`/shops/${shopId}`)
}

/** Un compte client ouvre sa boutique (fonction Postgres register_shop). */
export async function registerShop(input: RegisterShopInput): Promise<Result> {
  const parsed = registerSchema.safeParse(input)
  if (!parsed.success) return { error: firstIssue(parsed.error, 'Inscription invalide') }

  const supabase = await createServerSupabase()
  const { data: auth } = await supabase.auth.getClaims()
  if (!auth?.claims?.sub) return { error: 'Connectez-vous pour ouvrir une boutique' }

  const { error } = await supabase.rpc('register_shop', {
    p_name: parsed.data.name,
    p_address: parsed.data.address,
    p_lat: parsed.data.lat,
    p_lng: parsed.data.lng,
    p_phone: parsed.data.phone,
  })
  if (error) return { error: error.code === BUSINESS_ERROR ? error.message : 'La boutique n’a pas pu être créée, réessayez' }
  // catégorie devinée d'après le nom, modifiable dans les réglages (au mieux)
  await supabase.from('shops').update({ category: guessCategory(parsed.data.name) }).eq('owner_id', auth.claims.sub)
  revalidateCatalog()
  return {}
}

export async function createProduct(input: CreateProductInput): Promise<Result> {
  const parsed = createSchema.safeParse(input)
  if (!parsed.success) return { error: firstIssue(parsed.error, 'Produit invalide') }
  if (input.image && input.image.size > 0) {
    const imageError = checkImage(input.image)
    if (imageError) return { error: imageError }
  }

  const supabase = await createServerSupabase()
  const shop = await getOwnShop(supabase)
  if (!shop) return { error: 'Boutique introuvable' }

  let image: { url: string; path: string } | null = null
  if (input.image && input.image.size > 0) {
    const uploaded = await uploadImage(supabase, shop.id, input.image)
    if ('error' in uploaded) return { error: uploaded.error }
    image = uploaded
  }

  const { error } = await supabase
    .from('products')
    .insert({
      shop_id: shop.id,
      name: parsed.data.name,
      description: parsed.data.description || null,
      price_dzd: parsed.data.priceDzd,
      image_url: image?.url ?? null,
    })
    .select('id')
    .single()
  if (error) {
    if (image) await supabase.storage.from(BUCKET).remove([image.path])
    return { error: 'Le produit n’a pas pu être ajouté, réessayez' }
  }
  revalidateCatalog(shop.id)
  return {}
}

export async function updateProduct(id: string, input: UpdateProductInput): Promise<Result> {
  if (!productId.safeParse(id).success) return { error: 'Produit introuvable' }
  const parsed = updateSchema.safeParse(input)
  if (!parsed.success) return { error: firstIssue(parsed.error, 'Produit invalide') }
  const newImage = input.image && input.image.size > 0 ? input.image : null
  if (newImage) {
    const imageError = checkImage(newImage)
    if (imageError) return { error: imageError }
  }

  const supabase = await createServerSupabase()
  const shop = await getOwnShop(supabase)
  if (!shop) return { error: 'Boutique introuvable' }

  const patch: Record<string, unknown> = {}
  if (parsed.data.name !== undefined) patch.name = parsed.data.name
  if (parsed.data.description !== undefined) patch.description = parsed.data.description || null
  if (parsed.data.priceDzd !== undefined) patch.price_dzd = parsed.data.priceDzd
  if (parsed.data.isAvailable !== undefined) patch.is_available = parsed.data.isAvailable

  let oldImageUrl: string | null = null
  let uploaded: { url: string; path: string } | null = null
  if (newImage) {
    const { data: current } = await supabase
      .from('products')
      .select('image_url')
      .eq('id', id)
      .eq('shop_id', shop.id)
      .maybeSingle<{ image_url: string | null }>()
    if (!current) return { error: 'Produit introuvable' }
    oldImageUrl = current.image_url
    const result = await uploadImage(supabase, shop.id, newImage)
    if ('error' in result) return { error: result.error }
    uploaded = result
    patch.image_url = result.url
  }
  if (Object.keys(patch).length === 0) return {}

  // RLS : seule la boutique propriétaire modifie ; 0 ligne = produit d'une autre boutique.
  const { data, error } = await supabase.from('products').update(patch).eq('id', id).eq('shop_id', shop.id).select('id')
  if (error || !data || data.length === 0) {
    if (uploaded) await supabase.storage.from(BUCKET).remove([uploaded.path])
    return { error: error ? 'Le produit n’a pas pu être modifié, réessayez' : 'Produit introuvable' }
  }
  if (uploaded) await removeImage(supabase, oldImageUrl)
  revalidateCatalog(shop.id)
  return {}
}

export async function deleteProduct(id: string): Promise<Result> {
  if (!productId.safeParse(id).success) return { error: 'Produit introuvable' }
  const supabase = await createServerSupabase()
  const shop = await getOwnShop(supabase)
  if (!shop) return { error: 'Boutique introuvable' }

  const { data, error } = await supabase.from('products').delete().eq('id', id).eq('shop_id', shop.id).select('image_url')
  // Les lignes de commandes passées gardent leur instantané (product_id passe à null).
  if (error) return { error: 'Le produit n’a pas pu être supprimé, réessayez' }
  if (!data || data.length === 0) return { error: 'Produit introuvable' }
  await removeImage(supabase, (data[0] as { image_url: string | null }).image_url)
  revalidateCatalog(shop.id)
  return {}
}

export async function updateShopSettings(input: ShopSettingsInput): Promise<Result> {
  const parsed = shopSettingsSchema.safeParse(input)
  if (!parsed.success) return { error: firstIssue(parsed.error, 'Réglages invalides') }
  const supabase = await createServerSupabase()
  const shop = await getOwnShop(supabase)
  if (!shop) return { error: 'Boutique introuvable' }

  const { data, error } = await supabase
    .from('shops')
    .update({
      name: parsed.data.name,
      description: parsed.data.description || null,
      address: parsed.data.address,
      lat: parsed.data.lat,
      lng: parsed.data.lng,
      phone: parsed.data.phone,
      ...(parsed.data.category ? { category: parsed.data.category } : {}),
    })
    .eq('id', shop.id)
    .select('id')
  if (error || !data || data.length === 0) return { error: 'Les réglages n’ont pas pu être enregistrés, réessayez' }
  revalidateCatalog(shop.id)
  revalidatePath('/')
  return {}
}

/** Ouvre ou ferme la boutique (les clients ne commandent que si elle est ouverte). */
export async function setShopOpen(open: boolean): Promise<Result> {
  if (typeof open !== 'boolean') return { error: 'Valeur invalide' }
  const supabase = await createServerSupabase()
  const shop = await getOwnShop(supabase)
  if (!shop) return { error: 'Boutique introuvable' }
  const { data, error } = await supabase.from('shops').update({ is_open: open }).eq('id', shop.id).select('id')
  // Plus de points : la base explique pourquoi la boutique ne peut pas ouvrir
  if (error?.code === BUSINESS_ERROR) return { error: error.message }
  if (error || !data || data.length === 0) return { error: 'Impossible de changer l’ouverture, réessayez' }
  revalidateCatalog(shop.id)
  revalidatePath('/')
  return {}
}

const promoSchema = z.object({
  promoPriceDzd: z.int({ error: 'Prix promo invalide' }).min(1, { error: 'Prix promo invalide' }).nullable(),
  promoEndsAt: z.iso.datetime({ offset: true, error: 'Date de fin invalide' }).nullable(),
})

/** Met un produit en promotion (prix barré) ou retire la promotion (null). */
export async function setProductPromo(id: string, input: { promoPriceDzd: number | null; promoEndsAt: string | null }): Promise<Result> {
  if (!productId.safeParse(id).success) return { error: 'Produit introuvable' }
  const parsed = promoSchema.safeParse(input)
  if (!parsed.success) return { error: firstIssue(parsed.error, 'Promotion invalide') }
  const { promoPriceDzd, promoEndsAt } = parsed.data
  if (promoEndsAt && Date.parse(promoEndsAt) <= Date.now()) return { error: 'La date de fin doit être dans le futur' }

  const supabase = await createServerSupabase()
  const shop = await getOwnShop(supabase)
  if (!shop) return { error: 'Boutique introuvable' }
  const { data: product } = await supabase
    .from('products')
    .select('price_dzd')
    .eq('id', id)
    .eq('shop_id', shop.id)
    .maybeSingle<{ price_dzd: number }>()
  if (!product) return { error: 'Produit introuvable' }
  if (promoPriceDzd !== null && promoPriceDzd >= product.price_dzd) return { error: 'Le prix promo doit être inférieur au prix normal' }

  const { error } = await supabase
    .from('products')
    .update({ promo_price_dzd: promoPriceDzd, promo_ends_at: promoPriceDzd === null ? null : promoEndsAt })
    .eq('id', id)
    .eq('shop_id', shop.id)
  if (error) return { error: 'La promotion n’a pas pu être enregistrée, réessayez' }
  revalidateCatalog(shop.id)
  revalidatePath('/')
  return {}
}

/** Heures d'ouverture de la semaine (null = pas d'horaires : seul le bouton ouvert/fermé compte). */
export async function setOpeningHours(hours: OpeningHours | null): Promise<Result> {
  if (hours !== null && !isValidHours(hours)) return { error: 'Heures d’ouverture invalides' }
  const supabase = await createServerSupabase()
  const shop = await getOwnShop(supabase)
  if (!shop) return { error: 'Boutique introuvable' }
  const { data, error } = await supabase.from('shops').update({ opening_hours: hours }).eq('id', shop.id).select('id')
  if (error || !data || data.length === 0) return { error: 'Les horaires n’ont pas pu être enregistrés, réessayez' }
  revalidateCatalog(shop.id)
  revalidatePath('/')
  return {}
}

/** Tailles, couleurs, suppléments d'un produit ; liste vide = aucun choix. */
export async function setProductOptions(id: string, options: OptionGroup[]): Promise<Result> {
  if (!productId.safeParse(id).success) return { error: 'Produit introuvable' }
  const parsed = optionsSchema.safeParse(options)
  if (!parsed.success) return { error: firstIssue(parsed.error, 'Choix invalides') }
  const supabase = await createServerSupabase()
  const shop = await getOwnShop(supabase)
  if (!shop) return { error: 'Boutique introuvable' }
  const { data, error } = await supabase.from('products').update({ options: parsed.data }).eq('id', id).eq('shop_id', shop.id).select('id')
  if (error) return { error: error.code === BUSINESS_ERROR ? error.message : 'Le produit n’a pas pu être modifié, réessayez' }
  if (!data || data.length === 0) return { error: 'Produit introuvable' }
  revalidateCatalog(shop.id)
  return {}
}

/** Distance maximum de livraison, en km (null = pas de limite). */
export async function setMaxDistance(km: number | null): Promise<Result> {
  if (km !== null && !z.int().min(1).max(200).safeParse(km).success) return { error: 'Distance entre 1 et 200 km' }
  const supabase = await createServerSupabase()
  const shop = await getOwnShop(supabase)
  if (!shop) return { error: 'Boutique introuvable' }
  const { data, error } = await supabase.from('shops').update({ max_distance_km: km }).eq('id', shop.id).select('id')
  if (error || !data || data.length === 0) return { error: 'Les réglages n’ont pas pu être enregistrés, réessayez' }
  revalidateCatalog(shop.id)
  return {}
}

const importItem = z.object({
  name: z.string().trim().min(1).max(120),
  price_dzd: z.int().min(1).max(1_000_000),
  description: z.string().trim().max(500).optional(),
  is_available: z.boolean().optional(),
  image_url: z.string().trim().max(1000).optional(),
})
const importSchema = z.array(importItem).min(1, { error: 'Le fichier ne contient aucun produit' }).max(1000, {
  error: 'Trop de produits (1000 maximum par import)',
})

export type ImportResult = {
  error?: string
  created?: number
  updated?: number
  unchanged?: number
  skipped?: { line: number; name?: string; reason: string }[]
}

/** Import d'une liste de produits : tout passe ou rien ne change (fonction Postgres import_products). */
export async function importProducts(items: unknown, updateExisting: boolean): Promise<ImportResult> {
  const parsed = importSchema.safeParse(items)
  if (!parsed.success) return { error: firstIssue(parsed.error, 'Liste de produits invalide') }
  const supabase = await createServerSupabase()
  const shop = await getOwnShop(supabase)
  if (!shop) return { error: 'Boutique introuvable' }
  const { data, error } = await supabase.rpc('import_products', {
    p_items: parsed.data,
    p_update_existing: updateExisting === true,
  })
  if (error) {
    return { error: error.code === BUSINESS_ERROR ? error.message : 'L’import n’a pas pu se faire, aucun produit n’a été modifié' }
  }
  revalidateCatalog(shop.id)
  return data as ImportResult
}
