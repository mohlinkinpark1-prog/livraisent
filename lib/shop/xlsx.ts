/**
 * Lecture d'un classeur Excel (.xlsx) sans dépendance : un .xlsx est un zip de
 * fichiers XML. On lit chaque feuille en tableau de cellules (texte, nombre, booléen).
 * La décompression utilise `DecompressionStream`, présent dans les navigateurs
 * récents et dans Node 18+.
 */

import type { ImportRow, ImportTable } from './import'
import { tableFromRows } from './import'

export type ZipEntry = { name: string; method: number; size: number; offset: number }

function u16(b: Uint8Array, i: number) {
  return b[i] | (b[i + 1] << 8)
}
function u32(b: Uint8Array, i: number) {
  return (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0
}

/** Répertoire central du zip : nom, méthode et position de chaque fichier. */
export function zipEntries(b: Uint8Array): Map<string, ZipEntry> {
  let end = -1
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65_557); i--) {
    if (u32(b, i) === 0x06054b50) {
      end = i
      break
    }
  }
  if (end < 0) throw new Error('zip')
  const count = u16(b, end + 10)
  let p = u32(b, end + 16)
  const entries = new Map<string, ZipEntry>()
  const decoder = new TextDecoder()
  for (let n = 0; n < count; n++) {
    if (u32(b, p) !== 0x02014b50) throw new Error('zip')
    const nameLen = u16(b, p + 28)
    const name = decoder.decode(b.subarray(p + 46, p + 46 + nameLen))
    entries.set(name, { name, method: u16(b, p + 10), size: u32(b, p + 20), offset: u32(b, p + 42) })
    p += 46 + nameLen + u16(b, p + 30) + u16(b, p + 32)
  }
  return entries
}

/** Contenu brut d'un fichier du zip (stocké ou compressé « deflate »). */
export async function readZipEntry(b: Uint8Array, e: ZipEntry): Promise<Uint8Array> {
  const start = e.offset + 30 + u16(b, e.offset + 26) + u16(b, e.offset + 28)
  const raw = b.slice(start, start + e.size)
  if (e.method === 0) return raw
  if (e.method !== 8) throw new Error('zip')
  const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

async function readEntry(b: Uint8Array, e: ZipEntry): Promise<string> {
  return new TextDecoder().decode(await readZipEntry(b, e))
}

function unescapeXml(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e: string) => {
    if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1)))
    return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[e.toLowerCase()] ?? ''
  })
}

function attr(attrs: string, name: string): string | undefined {
  return new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(attrs)?.[1]
}

/** Texte d'un `<si>` ou d'un `<is>` : tous ses `<t>`, sans la phonétique `<rPh>`. */
function richText(xml: string): string {
  const plain = xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '')
  let out = ''
  for (const m of plain.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)) out += m[1]
  return unescapeXml(out)
}

function columnIndex(ref: string): number {
  const letters = /^[A-Z]+/.exec(ref)?.[0] ?? ''
  let n = 0
  for (const c of letters) n = n * 26 + (c.charCodeAt(0) - 64)
  return n - 1
}

function sheetRows(xml: string, shared: string[]): ImportRow[] {
  const rows: ImportRow[] = []
  let nextLine = 1
  for (const rm of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const line = Number(attr(rm[1], 'r')) || nextLine
    nextLine = line + 1
    const cells: unknown[] = []
    let nextCol = 0
    for (const cm of (rm[2] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = attr(cm[1], 'r')
      const col = ref ? columnIndex(ref) : nextCol
      nextCol = col + 1
      const type = attr(cm[1], 't')
      const body = cm[2] ?? ''
      const v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1]
      let value: unknown = ''
      if (type === 's') value = v !== undefined ? (shared[Number(v)] ?? '') : ''
      else if (type === 'inlineStr') value = richText(body)
      else if (type === 'str') value = v !== undefined ? unescapeXml(v) : ''
      else if (type === 'b') value = v === '1'
      else if (type === 'e') value = ''
      else if (v !== undefined) value = Number.isFinite(Number(v)) ? Number(v) : unescapeXml(v)
      cells[col] = value
    }
    for (let i = 0; i < cells.length; i++) if (cells[i] === undefined) cells[i] = ''
    rows.push({ line, cells })
  }
  return rows
}

/** Toutes les feuilles du classeur, ou null si le zip n'est pas un .xlsx. */
export async function readXlsx(bytes: Uint8Array): Promise<ImportTable[] | null> {
  const entries = zipEntries(bytes)
  const get = async (path: string) => {
    const e = entries.get(path)
    return e ? readEntry(bytes, e) : null
  }
  const workbook = await get('xl/workbook.xml')
  if (!workbook) return null

  const sharedXml = await get('xl/sharedStrings.xml')
  const shared = sharedXml ? [...sharedXml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map((m) => richText(m[1])) : []

  const rels = (await get('xl/_rels/workbook.xml.rels')) ?? ''
  const targets = new Map<string, string>()
  for (const m of rels.matchAll(/<Relationship\b([^>]*?)\/?>/g)) {
    const id = attr(m[1], 'Id')
    const target = attr(m[1], 'Target')
    if (id && target) targets.set(id, target.startsWith('/') ? target.slice(1) : `xl/${target}`)
  }

  const tables: ImportTable[] = []
  for (const m of workbook.matchAll(/<sheet\b([^>]*?)\/?>/g)) {
    const name = unescapeXml(attr(m[1], 'name') ?? `Feuille ${tables.length + 1}`)
    const id = attr(m[1], 'r:id')
    const path = (id && targets.get(id)) || `xl/worksheets/sheet${tables.length + 1}.xml`
    const xml = await get(path)
    if (xml) tables.push(tableFromRows(name, sheetRows(xml, shared)))
  }
  return tables
}
