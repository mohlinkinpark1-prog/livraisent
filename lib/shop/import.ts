/**
 * Import et export du catalogue d'une boutique.
 *
 * Formats lus : la sauvegarde Wassalli (JSON ou CSV exporté depuis « Mes produits »),
 * un tableur enregistré en CSV (Excel, LibreOffice, Google Sheets : séparateur « ; »,
 * « , » ou tabulation) ou un JSON venant d'un autre logiciel. Les noms de colonnes
 * sont reconnus en français, en anglais et en arabe.
 */

export type ImportItem = {
  name: string
  price_dzd: number
  description?: string
  is_available?: boolean
  image_url?: string
}

export type ImportRowError = { line: number; name?: string; reason: string }

export type ParsedImport = { items: ImportItem[]; errors: ImportRowError[] }

export type ExportProduct = {
  name: string
  description: string | null
  price_dzd: number
  is_available: boolean
  image_url: string | null
}

export const MAX_IMPORT_ROWS = 1000

type Field = keyof ImportItem

/** Noms de colonnes acceptés, comparés sans casse, accents ni ponctuation. */
const ALIASES: Record<Field, string[]> = {
  name: ['nom', 'name', 'produit', 'product', 'article', 'designation', 'libelle', 'title', 'titre', 'اسم', 'المنتج', 'الاسم'],
  price_dzd: ['prix', 'price', 'pricedzd', 'prixda', 'prixdzd', 'prixvente', 'prixdevente', 'pv', 'saleprice', 'tarif', 'prixunitaire', 'pu', 'السعر', 'ثمن', 'سعرالبيع'],
  description: ['description', 'desc', 'details', 'detail', 'descriptif', 'الوصف'],
  is_available: ['disponible', 'available', 'isavailable', 'dispo', 'disponibilite', 'enstock', 'stock', 'متوفر'],
  image_url: ['image', 'imageurl', 'photo', 'photourl', 'url', 'picture', 'صورة'],
}

export function normalizeHeader(h: string): string {
  return h
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[\s_\-().:/'’]/g, '')
}

const HEADER_TO_FIELD = new Map<string, Field>()
for (const [field, names] of Object.entries(ALIASES) as [Field, string[]][]) {
  for (const n of names) HEADER_TO_FIELD.set(normalizeHeader(n), field)
}

export function fieldOf(header: string): Field | null {
  return HEADER_TO_FIELD.get(normalizeHeader(header)) ?? null
}

/** « 1 200 DA », « 1200,00 », « 1.200 », 350 → dinars entiers ; null si illisible. */
export function parsePrice(raw: unknown): number | null {
  if (typeof raw === 'number') return Number.isFinite(raw) && raw > 0 ? Math.round(raw) : null
  if (typeof raw !== 'string') return null
  let s = raw
    .replace(/[\u00a0\u202f\s]/g, '')
    .replace(/(da|dzd|dinars?|دج|د\.ج)\.?$/i, '')
    .trim()
  if (s === '') return null
  if (/^\d{1,3}([.,]\d{3})+$/.test(s)) s = s.replace(/[.,]/g, '') // séparateur de milliers
  else s = s.replace(',', '.')
  if (!/^\d+(\.\d+)?$/.test(s)) return null
  const n = Math.round(Number(s))
  return n > 0 ? n : null
}

const YES = new Set(['oui', 'yes', 'true', 'vrai', '1', 'x', 'o', 'y', 'disponible', 'available', 'enstock', 'نعم', 'متوفر'])
const NO = new Set(['non', 'no', 'false', 'faux', '0', 'n', 'rupture', 'rupturedestock', 'indisponible', 'unavailable', 'لا', 'غيرمتوفر'])

/** Disponibilité : undefined quand la cellule est vide ou inconnue (le produit reste disponible). */
export function parseAvailable(raw: unknown): boolean | undefined {
  if (typeof raw === 'boolean') return raw
  if (typeof raw === 'number') return raw !== 0
  if (typeof raw !== 'string') return undefined
  // Colonne « Stock » d'un logiciel de caisse : une quantité (0 = rupture)
  const qty = raw.trim().replace(',', '.')
  if (/^-?\d+(\.\d+)?$/.test(qty)) return Number(qty) > 0
  const k = normalizeHeader(raw)
  if (YES.has(k)) return true
  if (NO.has(k)) return false
  return undefined
}

/** Découpe un CSV (guillemets, retours à la ligne dans une cellule) avec le séparateur donné. */
export function splitCsv(text: string, sep: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cell += '"'
          i++
        } else quoted = false
      } else cell += c
    } else if (c === '"' && cell === '') quoted = true
    else if (c === sep) {
      row.push(cell)
      cell = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else cell += c
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell)
    rows.push(row)
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''))
}

/** Séparateur le plus présent sur la ligne d'en-tête. */
export function detectSeparator(firstLine: string): string {
  const counts = [';', ',', '\t'].map((s) => [s, firstLine.split(s).length - 1] as const)
  counts.sort((a, b) => b[1] - a[1])
  return counts[0][1] > 0 ? counts[0][0] : ';'
}

function toItem(record: Partial<Record<Field, unknown>>, line: number, errors: ImportRowError[]): ImportItem | null {
  const name = typeof record.name === 'string' ? record.name.replace(/\s+/g, ' ').trim() : typeof record.name === 'number' ? String(record.name) : ''
  if (!name) {
    errors.push({ line, reason: 'Nom manquant' })
    return null
  }
  if (name.length > 120) {
    errors.push({ line, name: name.slice(0, 40), reason: 'Nom trop long (120 caractères maximum)' })
    return null
  }
  const price = parsePrice(record.price_dzd)
  if (price === null || price > 1_000_000) {
    errors.push({ line, name, reason: 'Prix manquant ou illisible' })
    return null
  }
  const item: ImportItem = { name, price_dzd: price }
  const description = typeof record.description === 'string' ? record.description.trim() : ''
  if (description) {
    if (description.length > 500) {
      errors.push({ line, name, reason: 'Description trop longue (500 caractères maximum)' })
      return null
    }
    item.description = description
  }
  const available = parseAvailable(record.is_available)
  if (available !== undefined) item.is_available = available
  const image = typeof record.image_url === 'string' ? record.image_url.trim() : ''
  if (image.startsWith('https://')) item.image_url = image
  return item
}

/** Retire les doublons du fichier (même nom), en gardant la première ligne. */
function dedupe(items: { item: ImportItem; line: number }[], errors: ImportRowError[]): ImportItem[] {
  const seen = new Set<string>()
  const out: ImportItem[] = []
  for (const { item, line } of items) {
    const key = productKey(item.name)
    if (seen.has(key)) {
      errors.push({ line, name: item.name, reason: 'Déjà présent plus haut dans le fichier' })
      continue
    }
    seen.add(key)
    out.push(item)
  }
  return out
}

/** Même règle que la base : minuscules, sans accents, espaces réduits. */
export function productKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

export function parseCsv(text: string): ParsedImport {
  const clean = text.replace(/^\ufeff/, '')
  const firstLine = clean.split(/\r?\n/, 1)[0] ?? ''
  const rows = splitCsv(clean, detectSeparator(firstLine))
  if (rows.length === 0) return { items: [], errors: [{ line: 1, reason: 'Le fichier est vide' }] }
  const fields = rows[0].map(fieldOf)
  if (!fields.includes('name') || !fields.includes('price_dzd')) {
    return {
      items: [],
      errors: [{ line: 1, reason: 'Colonnes « nom » et « prix » introuvables sur la première ligne' }],
    }
  }
  const errors: ImportRowError[] = []
  const found: { item: ImportItem; line: number }[] = []
  rows.slice(1).forEach((cells, i) => {
    const record: Partial<Record<Field, unknown>> = {}
    fields.forEach((f, col) => {
      if (f && record[f] === undefined) record[f] = cells[col] ?? ''
    })
    const item = toItem(record, i + 2, errors)
    if (item) found.push({ item, line: i + 2 })
  })
  return { items: dedupe(found, errors), errors }
}

export function parseJson(text: string): ParsedImport {
  let data: unknown
  try {
    data = JSON.parse(text.replace(/^\ufeff/, ''))
  } catch {
    return { items: [], errors: [{ line: 1, reason: 'Fichier JSON illisible' }] }
  }
  const list = Array.isArray(data)
    ? data
    : data && typeof data === 'object' && Array.isArray((data as { products?: unknown }).products)
      ? (data as { products: unknown[] }).products
      : null
  if (!list) return { items: [], errors: [{ line: 1, reason: 'Aucune liste de produits dans ce fichier' }] }
  const errors: ImportRowError[] = []
  const found: { item: ImportItem; line: number }[] = []
  list.forEach((entry, i) => {
    if (!entry || typeof entry !== 'object') {
      errors.push({ line: i + 1, reason: 'Ligne illisible' })
      return
    }
    const record: Partial<Record<Field, unknown>> = {}
    for (const [k, v] of Object.entries(entry)) {
      const f = fieldOf(k)
      if (f && record[f] === undefined) record[f] = v
    }
    const item = toItem(record, i + 1, errors)
    if (item) found.push({ item, line: i + 1 })
  })
  return { items: dedupe(found, errors), errors }
}

/** Lit un fichier d'après son nom ou son contenu. */
export function parseImportFile(fileName: string, text: string): ParsedImport {
  const trimmed = text.replace(/^\ufeff/, '').trimStart()
  const result = /\.json$/i.test(fileName) || trimmed.startsWith('[') || trimmed.startsWith('{') ? parseJson(text) : parseCsv(text)
  if (result.items.length > MAX_IMPORT_ROWS) {
    return {
      items: result.items.slice(0, MAX_IMPORT_ROWS),
      errors: [...result.errors, { line: MAX_IMPORT_ROWS + 1, reason: `Seuls les ${MAX_IMPORT_ROWS} premiers produits sont importés` }],
    }
  }
  return result
}

function csvCell(v: string): string {
  return /[";\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v
}

/** Sauvegarde CSV lisible par Excel (séparateur « ; », BOM pour les accents). */
export function toCsv(products: ExportProduct[]): string {
  const lines = ['nom;prix;description;disponible;image']
  for (const p of products) {
    lines.push(
      [p.name, String(p.price_dzd), p.description ?? '', p.is_available ? 'oui' : 'non', p.image_url ?? ''].map(csvCell).join(';'),
    )
  }
  return '\ufeff' + lines.join('\r\n') + '\r\n'
}

/** Sauvegarde JSON complète, relisible par l'import. */
export function toJson(shopName: string, products: ExportProduct[], exportedAt: string): string {
  return JSON.stringify({ format: 'wassalli-produits', version: 1, shop: shopName, exported_at: exportedAt, products }, null, 2)
}
