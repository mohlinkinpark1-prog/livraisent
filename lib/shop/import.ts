/**
 * Import et export du catalogue d'une boutique.
 *
 * L'import s'adapte tout seul au fichier : la sauvegarde Wassalli (JSON ou CSV),
 * un tableur (Excel .xlsx ou CSV, quel que soit le séparateur ou l'encodage), un JSON
 * venant d'un autre logiciel, ou la base d'un logiciel de caisse (.db SQLite, lue par
 * `lib/shop/sqlite.ts`). Le tout passe par un « tableau » (en-têtes + lignes) dont les
 * colonnes sont reconnues d'après leur nom (français, anglais, arabe, mots approchants)
 * puis, à défaut, d'après leur contenu. Le commerçant voit les colonnes choisies et peut
 * les changer avant d'importer.
 */

import { readXlsx } from './xlsx'

export type ImportItem = {
  name: string
  price_dzd: number
  description?: string
  is_available?: boolean
  image_url?: string
}

export type ImportRowError = { line: number; name?: string; reason: string }

export type ExportProduct = {
  name: string
  description: string | null
  price_dzd: number
  is_available: boolean
  image_url: string | null
}

export const MAX_IMPORT_ROWS = 1000

/** Ce qu'on sait lire d'une colonne. `active` : produit désactivé dans le logiciel d'origine. */
export type Column = keyof ImportItem | 'active'
export const COLUMNS: Column[] = ['name', 'price_dzd', 'description', 'is_available', 'image_url', 'active']

export type ImportRow = { line: number; cells: unknown[] }
/** Une feuille, une table ou une liste, avec sa ligne d'en-tête déjà repérée. */
export type ImportTable = { name: string; headers: string[]; rows: ImportRow[] }
/** Numéro de colonne (dans `headers`) pour chaque information. */
export type ColumnMapping = Partial<Record<Column, number>>

export type ParsedImport = {
  items: ImportItem[]
  errors: ImportRowError[]
  /** Colonnes obligatoires qu'il faut encore choisir. */
  missing?: ('name' | 'price_dzd')[]
}

// ---------------------------------------------------------------------------
// Lecture des valeurs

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

/** Minuscules, sans accents (latins ni arabes), sans espaces ni ponctuation. */
export function normalizeHeader(h: string): string {
  return h
    .normalize('NFD')
    .replace(/[\u0300-\u036f\u064b-\u065f\u0670]/g, '')
    .toLowerCase()
    .replace(/[\s_\-().:/'’]/g, '')
}

const YES = new Set(['oui', 'yes', 'true', 'vrai', '1', 'x', 'o', 'y', 'disponible', 'available', 'enstock', 'actif', 'active', 'نعم', 'متوفر'])
const NO = new Set(['non', 'no', 'false', 'faux', '0', 'n', 'rupture', 'rupturedestock', 'indisponible', 'unavailable', 'inactif', 'inactive', 'لا', 'غيرمتوفر'])

/** Disponibilité : undefined quand la cellule est vide ou inconnue (rien ne change). */
export function parseAvailable(raw: unknown): boolean | undefined {
  if (typeof raw === 'boolean') return raw
  if (typeof raw === 'number') return raw > 0
  if (typeof raw !== 'string') return undefined
  // Colonne « Stock » d'un logiciel de caisse : une quantité (0 = rupture)
  const qty = raw.trim().replace(',', '.')
  if (/^-?\d+(\.\d+)?$/.test(qty)) return Number(qty) > 0
  const k = normalizeHeader(raw)
  if (YES.has(k)) return true
  if (NO.has(k)) return false
  return undefined
}

function text(raw: unknown): string {
  if (typeof raw === 'string') return raw.replace(/\s+/g, ' ').trim()
  if (typeof raw === 'number' && Number.isFinite(raw)) return String(raw)
  return ''
}

// ---------------------------------------------------------------------------
// Reconnaissance des colonnes

/** Mots d'un en-tête : « PrixVente », « prix_vente », « Prix de vente TTC », « سعر البيع ». */
function headerWords(h: string): string[] {
  const words = h
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .normalize('NFD')
    .replace(/[\u0300-\u036f\u064b-\u065f\u0670]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9\u0600-\u06ff]+/)
    .filter(Boolean)
    .map((w) => (/^ال[\u0600-\u06ff]{2,}/.test(w) ? w.slice(2) : w))
  return words.length > 1 ? [...words, words.join('')] : words
}

type Rule = { strong: string[]; bonus?: string[]; reject?: string[] }

const RULES: Record<Column, Rule> = {
  name: {
    strong: ['nom', 'name', 'designation', 'libelle', 'produit', 'product', 'article', 'item', 'title', 'titre', 'intitule', 'اسم', 'منتج', 'سلعة'],
    bonus: ['produit', 'product', 'article', 'designation'],
    reject: ['prix', 'price', 'tarif', 'سعر', 'fournisseur', 'supplier', 'categorie', 'category', 'famille', 'client', 'customer', 'marque', 'brand', 'unite', 'unit', 'code', 'reference', 'ref', 'image', 'photo', 'description', 'desc', 'fichier', 'file'],
  },
  price_dzd: {
    strong: ['prix', 'price', 'tarif', 'pv', 'pu', 'pricedzd', 'prixda', 'prixdzd', 'سعر', 'ثمن'],
    bonus: ['vente', 'sale', 'selling', 'ttc', 'public', 'detail', 'retail', 'unitaire', 'بيع'],
    reject: ['code', 'id', 'ref', 'reference', 'numero', 'ean', 'barcode', 'telephone', 'tel', 'phone', 'achat', 'purchase', 'buy', 'cost', 'cout', 'revient', 'gros', 'wholesale', 'valeur', 'value', 'total', 'marge', 'margin', 'remise', 'discount', 'promo', 'ancien', 'old', 'tva', 'tax', 'شراء', 'جملة', 'تكلفة'],
  },
  description: {
    strong: ['description', 'desc', 'descriptif', 'details', 'وصف'],
    reject: ['prix', 'price', 'سعر'],
  },
  is_available: {
    strong: ['disponible', 'disponibilite', 'available', 'availability', 'isavailable', 'dispo', 'stock', 'enstock', 'instock', 'quantite', 'qte', 'qty', 'quantity', 'متوفر', 'كمية', 'مخزون'],
    bonus: ['actuel', 'current', 'disponible'],
    reject: ['minimum', 'min', 'alerte', 'alert', 'seuil', 'valeur', 'value', 'mouvement', 'movement', 'maximum', 'max', 'prix', 'price', 'id'],
  },
  image_url: {
    strong: ['image', 'imageurl', 'photo', 'photourl', 'picture', 'img', 'url', 'صورة'],
  },
  active: {
    strong: ['actif', 'active', 'estactif', 'isactive', 'enabled', 'visible', 'نشط'],
  },
}

/** 0 si l'en-tête ne correspond pas, -1 s'il est exclu (ex. « Prix achat » pour le prix). */
function headerScore(header: string, column: Column): number {
  const words = headerWords(header)
  const rule = RULES[column]
  if (rule.reject?.some((w) => words.includes(w))) return -1
  if (!rule.strong.some((w) => words.includes(w))) return 0
  const bonus = rule.bonus?.filter((w) => words.includes(w)).length ?? 0
  return 10 + 2 * bonus - (words.length > 1 ? 1 : 0)
}

/** Colonnes reconnues par leur seul nom, chaque colonne servant au plus une fois. */
function mappingFromHeaders(headers: string[]): ColumnMapping {
  const candidates: { col: number; column: Column; score: number }[] = []
  headers.forEach((h, col) => {
    for (const column of COLUMNS) {
      const score = headerScore(h, column)
      if (score > 0) candidates.push({ col, column, score })
    }
  })
  candidates.sort((a, b) => b.score - a.score || a.col - b.col)
  const mapping: ColumnMapping = {}
  const used = new Set<number>()
  for (const c of candidates) {
    if (mapping[c.column] !== undefined || used.has(c.col)) continue
    mapping[c.column] = c.col
    used.add(c.col)
  }
  return mapping
}

const SAMPLE = 200

function columnValues(table: ImportTable, col: number): unknown[] {
  return table.rows.slice(0, SAMPLE).map((r) => r.cells[col]).filter((v) => text(v) !== '')
}

function priceRatio(values: unknown[]): number {
  return values.length === 0 ? 0 : values.filter((v) => parsePrice(v) !== null).length / values.length
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b)
  return s.length ? s[Math.floor(s.length / 2)] : 0
}

/** Colonnes de nom et de prix devinées d'après leur contenu, quand l'en-tête ne dit rien. */
function guessFromContent(table: ImportTable, mapping: ColumnMapping): void {
  const used = new Set(Object.values(mapping))
  const width = Math.max(table.headers.length, ...table.rows.slice(0, SAMPLE).map((r) => r.cells.length))
  const cols = Array.from({ length: width }, (_, c) => c).filter((c) => !used.has(c))

  if (mapping.price_dzd !== undefined && priceRatio(columnValues(table, mapping.price_dzd)) < 0.5) {
    delete mapping.price_dzd
  }
  if (mapping.price_dzd === undefined) {
    const numeric = cols
      .filter((c) => headerScore(table.headers[c] ?? '', 'price_dzd') >= 0 && headerScore(table.headers[c] ?? '', 'is_available') <= 0)
      .map((c) => ({ c, values: columnValues(table, c) }))
      .filter(({ values }) => values.length > 0 && priceRatio(values) >= 0.8)
      // Un code-barre ou un numéro n'est pas un prix : on écarte les nombres de plus de 7 chiffres.
      .filter(({ values }) => values.every((v) => text(v).replace(/\D/g, '').length <= 7))
      .map(({ c, values }) => ({ c, median: median(values.map((v) => parsePrice(v) ?? 0)) }))
      .sort((a, b) => b.median - a.median)
    if (numeric[0]) {
      mapping.price_dzd = numeric[0].c
      used.add(numeric[0].c)
    }
  }

  if (mapping.name === undefined) {
    const textual = cols
      .filter((c) => !used.has(c) && headerScore(table.headers[c] ?? '', 'name') >= 0)
      .map((c) => {
        const values = columnValues(table, c).map(text)
        const words = values.filter((v) => parsePrice(v) === null && !/^https?:\/\//.test(v))
        return { c, values, words }
      })
      .filter(({ values, words }) => values.length > 0 && words.length / values.length >= 0.8)
      .map(({ c, words }) => ({
        c,
        distinct: new Set(words.map(productKey)).size / words.length,
        length: words.reduce((n, w) => n + w.length, 0) / words.length,
        spaces: words.filter((w) => w.includes(' ')).length / words.length,
      }))
      .filter((x) => x.distinct >= 0.6)
      // Une désignation a des espaces et du texte ; une référence (« ACC-001 ») non.
      .sort((a, b) => b.spaces - a.spaces || b.length - a.length)
    if (textual[0]) mapping.name = textual[0].c
  }
}

/** Colonnes à utiliser : d'abord les en-têtes, puis le contenu. */
export function detectMapping(table: ImportTable): ColumnMapping {
  const mapping = mappingFromHeaders(table.headers)
  guessFromContent(table, mapping)
  return mapping
}

/** Plus c'est haut, plus la table ressemble à une liste de produits. */
export function tableScore(table: ImportTable, mapping = detectMapping(table)): number {
  if (table.rows.length === 0) return 0
  const byHeader = mappingFromHeaders(table.headers)
  let score = 0
  if (mapping.name !== undefined) score += byHeader.name === mapping.name ? 3 : 1
  if (mapping.price_dzd !== undefined) score += byHeader.price_dzd === mapping.price_dzd ? 3 : 1
  if (/produit|product|article|item|stock|catalog|inventaire|inventory|منتج|سلع/i.test(table.name)) score += 1
  return score
}

// ---------------------------------------------------------------------------
// Ligne d'en-tête

function headerRowScore(cells: unknown[]): number {
  const m = mappingFromHeaders(cells.map(text))
  return (m.name !== undefined ? 2 : 0) + (m.price_dzd !== undefined ? 2 : 0) + Object.keys(m).length
}

/** Repère la ligne d'en-tête parmi les premières (titre ou lignes vides au-dessus). */
export function tableFromRows(name: string, rows: ImportRow[]): ImportTable {
  const filled = rows.filter((r) => r.cells.some((c) => text(c) !== ''))
  let best = -1
  let bestScore = 0
  filled.slice(0, 10).forEach((r, i) => {
    const s = headerRowScore(r.cells)
    if (s > bestScore) {
      best = i
      bestScore = s
    }
  })
  if (best < 0 && filled.length > 1) {
    // Aucun en-tête connu : la première ligne en est un si elle n'a aucun nombre
    // alors que la suivante en a.
    const isHeader = (cells: unknown[]) => cells.every((c) => text(c) === '' || parsePrice(c) === null)
    if (isHeader(filled[0].cells) && !isHeader(filled[1].cells)) best = 0
  }
  if (best < 0) {
    const width = Math.max(0, ...filled.map((r) => r.cells.length))
    return { name, headers: Array.from({ length: width }, (_, i) => `Colonne ${columnLetter(i)}`), rows: filled }
  }
  return { name, headers: filled[best].cells.map(text), rows: filled.slice(best + 1) }
}

export function columnLetter(i: number): string {
  let s = ''
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s
  return s
}

// ---------------------------------------------------------------------------
// Du tableau aux produits

function toItem(record: Partial<Record<Column, unknown>>, line: number, errors: ImportRowError[]): ImportItem | null {
  const name = text(record.name)
  if (!name) {
    errors.push({ line, reason: 'Nom manquant' })
    return null
  }
  if (name.length > 120) {
    errors.push({ line, name: name.slice(0, 40), reason: 'Nom trop long (120 caractères maximum)' })
    return null
  }
  if (record.active !== undefined && parseAvailable(record.active) === false) {
    errors.push({ line, name, reason: 'Produit désactivé dans le logiciel d’origine' })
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

/** Même règle que la base : minuscules, sans accents, espaces réduits. */
export function productKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

/** Transforme un tableau en produits avec les colonnes données (ou devinées). */
export function parseTable(table: ImportTable, mapping: ColumnMapping = detectMapping(table)): ParsedImport {
  const missing = (['name', 'price_dzd'] as const).filter((c) => mapping[c] === undefined)
  if (missing.length > 0) {
    return {
      items: [],
      missing,
      errors: [{ line: 1, reason: missing.length === 2 ? 'Choisissez la colonne du nom et celle du prix' : missing[0] === 'name' ? 'Choisissez la colonne du nom' : 'Choisissez la colonne du prix' }],
    }
  }
  const errors: ImportRowError[] = []
  const seen = new Set<string>()
  const items: ImportItem[] = []
  for (const row of table.rows) {
    const record: Partial<Record<Column, unknown>> = {}
    for (const column of COLUMNS) {
      const col = mapping[column]
      if (col !== undefined) record[column] = row.cells[col] ?? ''
    }
    const item = toItem(record, row.line, errors)
    if (!item) continue
    const key = productKey(item.name)
    if (seen.has(key)) {
      errors.push({ line: row.line, name: item.name, reason: 'Déjà présent plus haut dans le fichier' })
      continue
    }
    seen.add(key)
    items.push(item)
  }
  if (items.length > MAX_IMPORT_ROWS) {
    errors.push({ line: 0, reason: 'Seuls les 1000 premiers produits sont importés' })
    items.length = MAX_IMPORT_ROWS
  }
  return { items, errors }
}

// ---------------------------------------------------------------------------
// Formats texte : CSV et JSON

/** Découpe un CSV (guillemets, retours à la ligne dans une cellule) avec le séparateur donné. */
export function splitCsv(input: string, sep: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < input.length; i++) {
    const c = input[i]
    if (quoted) {
      if (c === '"') {
        if (input[i + 1] === '"') {
          cell += '"'
          i++
        } else quoted = false
      } else cell += c
    } else if (c === '"' && cell === '') quoted = true
    else if (c === sep) {
      row.push(cell)
      cell = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && input[i + 1] === '\n') i++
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

/** Séparateur le plus régulier sur les premières lignes (un titre au-dessus ne compte pas). */
export function detectSeparator(sample: string): string {
  const lines = sample.split(/\r?\n/).filter((l) => l.trim() !== '').slice(0, 10)
  let best = ';'
  let bestScore = 0
  for (const sep of [';', ',', '\t', '|']) {
    const freq = new Map<number, number>()
    for (const l of lines) {
      const n = l.split(sep).length - 1
      if (n > 0) freq.set(n, (freq.get(n) ?? 0) + 1)
    }
    // Lignes qui ont le même nombre de séparateurs, puis lignes qui en ont.
    const score = Math.max(0, ...freq.values()) * 100 + [...freq.values()].reduce((a, b) => a + b, 0)
    if (score > bestScore) {
      best = sep
      bestScore = score
    }
  }
  return best
}

export function csvTable(input: string, name = 'Feuille'): ImportTable {
  const clean = input.replace(/^\ufeff/, '')
  const rows = splitCsv(clean, detectSeparator(clean.slice(0, 20_000)))
  return tableFromRows(name, rows.map((cells, i) => ({ line: i + 1, cells })))
}

function objectsTable(name: string, list: unknown[]): ImportTable {
  const headers: string[] = []
  for (const entry of list.slice(0, SAMPLE)) {
    if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
      for (const k of Object.keys(entry)) if (!headers.includes(k)) headers.push(k)
    }
  }
  const rows = list.map((entry, i) => {
    const obj = entry && typeof entry === 'object' && !Array.isArray(entry) ? (entry as Record<string, unknown>) : {}
    return { line: i + 1, cells: headers.map((h) => obj[h]) }
  })
  return { name, headers, rows }
}

/** Toutes les listes d'objets d'un JSON : la racine, ou ses propriétés (`products`, `data`…). */
export function jsonTables(input: string): ImportTable[] | { error: string } {
  let data: unknown
  try {
    data = JSON.parse(input.replace(/^\ufeff/, ''))
  } catch {
    return { error: 'Fichier JSON illisible' }
  }
  const isList = (v: unknown): v is unknown[] => Array.isArray(v) && v.some((e) => e && typeof e === 'object' && !Array.isArray(e))
  if (isList(data)) return [objectsTable('Liste', data)]
  if (data && typeof data === 'object') {
    const tables: ImportTable[] = []
    for (const [k, v] of Object.entries(data)) {
      if (isList(v)) tables.push(objectsTable(k, v))
      else if (v && typeof v === 'object' && !Array.isArray(v)) {
        for (const [k2, v2] of Object.entries(v)) if (isList(v2)) tables.push(objectsTable(`${k}.${k2}`, v2))
      }
    }
    if (tables.length > 0) return tables
  }
  return { error: 'Aucune liste de produits dans ce fichier' }
}

// ---------------------------------------------------------------------------
// Fichier → tableaux

/** UTF-8 (avec ou sans BOM), UTF-16 (« Texte Unicode » d'Excel) ou Windows-1252 (CSV d'Excel). */
export function decodeText(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes.subarray(2))
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes.subarray(2))
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\ufeff/, '')
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

export type ReadResult = { tables: ImportTable[] } | { error: string }

/** Tableaux d'un fichier texte (CSV ou JSON). */
export function tablesFromText(fileName: string, input: string): ReadResult {
  const trimmed = input.replace(/^\ufeff/, '').trimStart()
  if (trimmed === '') return { error: 'Le fichier est vide' }
  if (/\.json$/i.test(fileName) || trimmed.startsWith('[') || trimmed.startsWith('{')) {
    const r = jsonTables(input)
    return Array.isArray(r) ? { tables: r } : r
  }
  return { tables: [csvTable(input)] }
}

const startsWith = (b: Uint8Array, sig: number[]) => sig.every((x, i) => b[i] === x)

/**
 * Lit n'importe quel fichier accepté. `readSqlite` est passé par l'écran (il charge
 * sql.js dans le navigateur) ; sans lui, une base .db est refusée.
 */
export async function readImportBytes(
  fileName: string,
  bytes: Uint8Array,
  readSqlite?: (bytes: Uint8Array) => Promise<ImportTable[]>,
): Promise<ReadResult> {
  if (bytes.length === 0) return { error: 'Le fichier est vide' }
  if (startsWith(bytes, [0x53, 0x51, 0x4c, 0x69, 0x74, 0x65, 0x20, 0x66, 0x6f, 0x72, 0x6d, 0x61, 0x74, 0x20, 0x33, 0x00])) {
    if (!readSqlite) return { error: 'Base de données non prise en charge ici' }
    try {
      return { tables: await readSqlite(bytes) }
    } catch {
      return { error: 'Base de données illisible (fichier abîmé ou protégé par mot de passe)' }
    }
  }
  if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04])) {
    try {
      const tables = await readXlsx(bytes)
      return tables ? { tables } : { error: 'Ce fichier compressé n’est pas un classeur Excel : enregistrez-le en .xlsx ou en CSV' }
    } catch {
      return { error: 'Classeur Excel illisible : enregistrez-le de nouveau en .xlsx ou en CSV' }
    }
  }
  if (startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0])) {
    return { error: 'Ancien format Excel (.xls) : ouvrez-le et enregistrez-le en .xlsx ou en CSV' }
  }
  if (bytes.subarray(0, 4096).filter((b) => b === 0).length > 64 && !(bytes[0] === 0xff || bytes[0] === 0xfe)) {
    return { error: 'Format de fichier inconnu : utilisez un fichier Excel, CSV, JSON ou une base .db' }
  }
  return tablesFromText(fileName, decodeText(bytes))
}

/** La table la plus ressemblante à une liste de produits en premier. */
export function rankTables(tables: ImportTable[]): ImportTable[] {
  return tables
    .filter((t) => t.rows.length > 0)
    .map((t, i) => ({ t, i, s: tableScore(t) }))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.t)
}

/** Raccourci (tests, fichiers texte) : lit le texte et importe la meilleure table. */
export function parseImportFile(fileName: string, input: string): ParsedImport {
  const r = tablesFromText(fileName, input)
  if ('error' in r) return { items: [], errors: [{ line: 1, reason: r.error }] }
  const [best] = rankTables(r.tables)
  if (!best) return { items: [], errors: [{ line: 1, reason: 'Le fichier est vide' }] }
  return parseTable(best)
}

// ---------------------------------------------------------------------------
// Sauvegarde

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
