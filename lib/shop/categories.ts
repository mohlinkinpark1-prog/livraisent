/** Catégories de boutiques : pastilles de l'accueil et choix dans les réglages. */
export const SHOP_CATEGORIES = [
  { slug: 'epicerie', label: 'Épicerie' },
  { slug: 'boulangerie', label: 'Boulangerie' },
  { slug: 'boucherie', label: 'Boucherie' },
  { slug: 'fruits-legumes', label: 'Fruits et légumes' },
  { slug: 'restaurant', label: 'Restaurant' },
  { slug: 'telephonie', label: 'Téléphonie' },
  { slug: 'beaute', label: 'Beauté et santé' },
  { slug: 'autre', label: 'Autre' },
] as const

export type ShopCategory = (typeof SHOP_CATEGORIES)[number]['slug']

export const CATEGORY_SLUGS = SHOP_CATEGORIES.map((c) => c.slug) as [ShopCategory, ...ShopCategory[]]

export function isShopCategory(value: unknown): value is ShopCategory {
  return typeof value === 'string' && (CATEGORY_SLUGS as string[]).includes(value)
}

export function categoryLabel(slug: string | null | undefined): string {
  return SHOP_CATEGORIES.find((c) => c.slug === slug)?.label ?? 'Autre'
}

// Mots qui trahissent le type de boutique (français, arabe, darija courante).
// L'ordre compte : la première catégorie reconnue l'emporte.
const KEYWORDS: [ShopCategory, RegExp][] = [
  ['boulangerie', /boulang|pâtiss|patiss|viennois|\bpain\b|مخبز|خبز|حلويات/i],
  ['boucherie', /bouch|viande|volaille|poulet|جزار|لحم|دجاج/i],
  ['fruits-legumes', /fruit|légume|legume|primeur|خضر|فواكه/i],
  ['restaurant', /restau|pizz|fast.?food|snack|sandwich|grill|traiteur|cuisine|مطعم|بيتزا/i],
  ['telephonie', /phone|téléphon|telephon|mobile|smartphone|chargeur|accessoire|informatique|هاتف|هواتف/i],
  ['beaute', /beaut|cosmét|cosmet|parfum|para.?pharma|pharma|coiff|صيدلية|عطور|تجميل/i],
  ['epicerie', /épic|epic|supérette|superette|alimentation|supermarch|marché|market|بقالة|مواد غذائية/i],
]

/** Catégorie probable d'après le nom et la description ; « autre » si rien ne colle. */
export function guessCategory(name: string, description?: string | null): ShopCategory {
  const text = `${name} ${description ?? ''}`
  for (const [slug, re] of KEYWORDS) if (re.test(text)) return slug
  return 'autre'
}
