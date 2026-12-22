/** Types de boutiques : pastilles de l'accueil et choix dans les réglages (mêmes slugs que shops_category_check). */
export const SHOP_CATEGORIES = [
  { slug: 'epicerie', label: 'Épicerie' },
  { slug: 'boulangerie', label: 'Boulangerie' },
  { slug: 'patisserie', label: 'Pâtisserie' },
  { slug: 'boucherie', label: 'Boucherie' },
  { slug: 'poissonnerie', label: 'Poissonnerie' },
  { slug: 'fruits-legumes', label: 'Fruits et légumes' },
  { slug: 'restaurant', label: 'Restaurant' },
  { slug: 'cafe', label: 'Café' },
  { slug: 'pharmacie', label: 'Pharmacie' },
  { slug: 'beaute', label: 'Beauté et parfums' },
  { slug: 'vetements', label: 'Vêtements et chaussures' },
  { slug: 'bijouterie', label: 'Bijoux et montres' },
  { slug: 'telephonie', label: 'Téléphonie' },
  { slug: 'informatique', label: 'Informatique' },
  { slug: 'electromenager', label: 'Électroménager' },
  { slug: 'maison', label: 'Meubles et maison' },
  { slug: 'quincaillerie', label: 'Quincaillerie' },
  { slug: 'librairie', label: 'Librairie et papeterie' },
  { slug: 'jouets', label: 'Jouets et bébé' },
  { slug: 'sport', label: 'Sport' },
  { slug: 'fleurs-cadeaux', label: 'Fleurs et cadeaux' },
  { slug: 'pieces-auto', label: 'Pièces auto et moto' },
  { slug: 'animalerie', label: 'Animalerie' },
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
// L'ordre compte : la première catégorie reconnue l'emporte, donc les mots
// précis passent avant les mots vagues (« accessoires », « marché »).
const KEYWORDS: [ShopCategory, RegExp][] = [
  ['boulangerie', /boulang|viennois|\bpain\b|مخبز|خبز/i],
  ['patisserie', /pâtiss|patiss|gâteau|gateau|confiserie|حلويات/i],
  ['poissonnerie', /poisson|fruits de mer|سمك|حوت/i],
  ['boucherie', /bouch|viande|volaille|poulet|جزار|لحم|دجاج/i],
  ['fruits-legumes', /fruit|légume|legume|primeur|خضر|فواكه/i],
  ['restaurant', /restau|pizz|fast.?food|snack|sandwich|grill|traiteur|مطعم|بيتزا/i],
  ['pharmacie', /pharma|صيدلية/i],
  ['beaute', /beaut|cosmét|cosmet|parfum|coiff|عطور|تجميل/i],
  ['animalerie', /animal|croquette|vétérin|veterin|حيوان/i],
  ['pieces-auto', /pièces? (auto|moto|détach)|pieces? (auto|moto|detach)|pneu|قطع غيار/i],
  ['electromenager', /électro.?ménager|electro.?menager|climatis|كهرومنزلية/i],
  ['informatique', /informatique|ordinateur|\bpc\b|gaming|imprimante|حاسوب|إعلام آلي/i],
  ['telephonie', /phone|téléphon|telephon|mobile|chargeur|هاتف|هواتف/i],
  ['bijouterie', /bijou|montre|horlog|مجوهرات|ساعات/i],
  ['vetements', /vêtement|vetement|habill|chaussure|boutique de mode|prêt.à.porter|hijab|ملابس|أحذية/i],
  ['jouets', /jouet|bébé|bebe|puéricult|ألعاب|أطفال/i],
  ['librairie', /librairie|papeterie|fourniture.? scolaire|مكتبة|قرطاسية/i],
  ['quincaillerie', /quincaill|bricol|outillage|droguerie|plomberie|خردوات/i],
  ['maison', /meuble|décor|decor|vaisselle|literie|أثاث|ديكور/i],
  ['sport', /\bsport|fitness|رياض/i],
  ['fleurs-cadeaux', /fleur|cadeau|ورود|هدايا/i],
  ['epicerie', /épic|epic|supérette|superette|alimentation|supermarch|marché|market|بقالة|مواد غذائية/i],
  ['cafe', /\bcafé|\bcafe|cafét|salon de thé|مقهى/i],
]

/** Catégorie probable d'après le nom et la description ; « autre » si rien ne colle. */
export function guessCategory(name: string, description?: string | null): ShopCategory {
  const text = `${name} ${description ?? ''}`
  for (const [slug, re] of KEYWORDS) if (re.test(text)) return slug
  return 'autre'
}
