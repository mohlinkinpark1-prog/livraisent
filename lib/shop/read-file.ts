/**
 * Reconnaît le format d'un fichier d'après son contenu (pas seulement son nom)
 * et le transforme en tableaux, pour que le commerçant puisse importer la
 * sauvegarde de n'importe quel logiciel, même ancien :
 *
 * - tableurs : Excel .xlsx (lecteur maison), .xls 97-2003, .xlsb, LibreOffice .ods,
 *   Lotus 1-2-3, Quattro Pro, SYLK, page HTML, XML Excel 2003 (SheetJS) ;
 * - bases : SQLite (.db, .sqlite : sql.js), Access .mdb / .accdb (mdb-reader),
 *   dBase / FoxPro / Clipper .dbf (SheetJS) ;
 * - sauvegardes texte : CSV, JSON, XML, SQL (MySQL, PostgreSQL, SQLite, SQL Server) ;
 * - archives : .zip, .gz, .tar, .tgz (chaque fichier à l'intérieur est lu).
 *
 * Les lecteurs lourds (SheetJS, mdb-reader, sql.js) ne sont chargés que pour le
 * format qui en a besoin. Rien ne quitte le navigateur avant l'import.
 */

import { decodeText, tableFromRows, tablesFromText, type ImportTable, type ReadResult } from './import'
import { readXlsx, readZipEntry, zipEntries } from './xlsx'

export type Readers = {
  /** Lecture SQLite : sql.js chargé dans le navigateur, ou injecté par les tests. */
  sqlite?: (bytes: Uint8Array) => Promise<ImportTable[]>
}

const MAX_DEPTH = 3
const MAX_ARCHIVE_FILES = 40
const ROW_LIMIT = 5000

const startsWith = (b: Uint8Array, sig: number[] | string, at = 0) =>
  typeof sig === 'string'
    ? [...sig].every((c, i) => b[at + i] === c.charCodeAt(0))
    : sig.every((x, i) => b[at + i] === x)

const ext = (name: string) => /\.([a-z0-9]+)$/i.exec(name)?.[1].toLowerCase() ?? ''

/** Bases qu'on ne peut pas ouvrir dans un navigateur : on dit comment les exporter. */
const EXPORT_ADVICE: Record<string, string> = {
  firebird: 'Base Firebird ou InterBase : elle ne peut pas être lue directement. Dans votre logiciel, exportez la liste des articles en Excel ou en CSV, puis importez ce fichier.',
  paradox: 'Base Paradox : elle ne peut pas être lue directement. Dans votre logiciel, exportez la liste des articles en Excel ou en CSV, puis importez ce fichier.',
  sqlserver: 'Sauvegarde SQL Server : elle ne peut pas être lue directement. Exportez la table des articles en Excel ou CSV, ou générez un script SQL avec les données.',
  mysql: 'Fichiers internes de MySQL : faites plutôt une sauvegarde .sql (phpMyAdmin, « Exporter ») ou un export CSV.',
  archive: 'Archive RAR ou 7-Zip : décompressez-la d’abord, ou recompressez-la en .zip.',
}

function advice(kind: keyof typeof EXPORT_ADVICE): ReadResult {
  return { error: EXPORT_ADVICE[kind] }
}

// ---------------------------------------------------------------------------
// Lecteurs

let xlsxLib: Promise<typeof import('@e965/xlsx')> | null = null
function loadSheetJs() {
  xlsxLib ??= Promise.all([import('@e965/xlsx'), import('@e965/xlsx/dist/cpexcel.full.mjs')]).then(([XLSX, cp]) => {
    XLSX.set_cptable(cp)
    return XLSX
  })
  return xlsxLib
}

/** Toutes les feuilles d'un tableur ou d'un fichier .dbf, via SheetJS. */
async function readWithSheetJs(bytes: Uint8Array): Promise<ImportTable[]> {
  const XLSX = await loadSheetJs()
  const wb = XLSX.read(bytes, { type: 'array', cellDates: false, cellHTML: false, sheetRows: ROW_LIMIT + 50 })
  return wb.SheetNames.map((name) => {
    const ws = wb.Sheets[name]
    const first = ws['!ref'] ? XLSX.utils.decode_range(ws['!ref']).s.r : 0
    const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true, defval: '', blankrows: true })
    return tableFromRows(
      name,
      rows.map((cells, i) => ({ line: first + i + 1, cells: cells.map((v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v)) })),
    )
  })
}

/** Base Access (.mdb 97 à 2003, .accdb 2007 et plus). */
async function readAccess(bytes: Uint8Array): Promise<ImportTable[]> {
  const [{ default: MDBReader }, { Buffer }] = await Promise.all([import('mdb-reader'), import('buffer')])
  const reader = new MDBReader(Buffer.from(bytes) as unknown as ConstructorParameters<typeof MDBReader>[0])
  return reader.getTableNames().map((name) => {
    const table = reader.getTable(name)
    const headers = table.getColumnNames()
    const data = table.getData({ rowLimit: ROW_LIMIT })
    return {
      name,
      headers,
      rows: data.map((row, i) => ({
        line: i + 1,
        cells: headers.map((h) => {
          const v = (row as Record<string, unknown>)[h]
          if (v instanceof Date) return v.toISOString().slice(0, 10)
          if (v === null || v === undefined || typeof v === 'object') return ''
          return v
        }),
      })),
    }
  })
}

async function gunzip(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

/** Fichiers d'une archive .tar (format ustar). */
function untar(bytes: Uint8Array): { name: string; data: Uint8Array }[] {
  const out: { name: string; data: Uint8Array }[] = []
  const dec = new TextDecoder()
  for (let p = 0; p + 512 <= bytes.length && out.length < MAX_ARCHIVE_FILES; ) {
    const header = bytes.subarray(p, p + 512)
    if (header.every((b) => b === 0)) break
    const name = dec.decode(header.subarray(0, 100)).split('\0')[0]
    const size = parseInt(dec.decode(header.subarray(124, 136)).split('\0')[0].trim() || '0', 8)
    const type = String.fromCharCode(header[156])
    if ((type === '0' || type === '\0') && name) out.push({ name, data: bytes.subarray(p + 512, p + 512 + size) })
    p += 512 + Math.ceil(size / 512) * 512
  }
  return out
}

async function fromArchive(files: { name: string; data: () => Promise<Uint8Array> }[], readers: Readers, depth: number): Promise<ReadResult> {
  const tables: ImportTable[] = []
  let lastError: string | null = null
  const useful = files.filter((f) => !/(^|\/)(__MACOSX|\.)/.test(f.name) && !f.name.endsWith('/'))
  for (const f of useful.slice(0, MAX_ARCHIVE_FILES)) {
    const r = await readImportBytes(f.name, await f.data(), readers, depth + 1)
    if ('error' in r) lastError = r.error
    else {
      const short = f.name.split('/').pop()
      for (const t of r.tables) tables.push({ ...t, name: r.tables.length > 1 ? `${short} › ${t.name}` : (short ?? t.name) })
    }
  }
  if (tables.length > 0) return { tables }
  return { error: lastError ?? 'Archive vide' }
}

// ---------------------------------------------------------------------------
// Aiguillage

/** Lit n'importe quel fichier accepté et rend ses tableaux, ou une explication. */
export async function readImportBytes(fileName: string, bytes: Uint8Array, readers: Readers = {}, depth = 0): Promise<ReadResult> {
  if (bytes.length === 0) return { error: 'Le fichier est vide' }
  if (depth > MAX_DEPTH) return { error: 'Archive trop imbriquée' }
  const e = ext(fileName)

  try {
    // Bases de données
    if (startsWith(bytes, 'SQLite format 3\0')) {
      if (!readers.sqlite) return { error: 'Base de données non prise en charge ici' }
      return { tables: await readers.sqlite(bytes) }
    }
    if (startsWith(bytes, 'Standard Jet DB', 4) || startsWith(bytes, 'Standard ACE DB', 4)) {
      return { tables: await readAccess(bytes) }
    }

    // Archives et classeurs compressés
    if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04]) || startsWith(bytes, [0x50, 0x4b, 0x05, 0x06])) {
      const entries = zipEntries(bytes)
      if (entries.has('xl/workbook.xml')) return { tables: (await readXlsx(bytes)) ?? [] }
      if (entries.has('xl/workbook.bin') || entries.has('content.xml') || entries.has('Index/Document.iwa')) {
        return { tables: await readWithSheetJs(bytes) }
      }
      return fromArchive(
        [...entries.values()].map((en) => ({ name: en.name, data: () => readZipEntry(bytes, en) })),
        readers,
        depth,
      )
    }
    if (startsWith(bytes, [0x1f, 0x8b])) {
      const inner = await gunzip(bytes)
      const innerName = fileName.replace(/\.t?gz$/i, (m) => (m.toLowerCase() === '.tgz' ? '.tar' : ''))
      return readImportBytes(innerName, inner, readers, depth + 1)
    }
    if (startsWith(bytes, 'ustar', 257)) {
      return fromArchive(untar(bytes).map((f) => ({ name: f.name, data: async () => f.data })), readers, depth)
    }
    if (startsWith(bytes, 'Rar!') || startsWith(bytes, [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c])) return advice('archive')

    // Bases qu'on sait reconnaître mais pas ouvrir
    if (['fdb', 'gdb', 'ib', 'fbk', 'gbk'].includes(e)) return advice('firebird')
    if (['px', 'mb'].includes(e) || (e === 'db' && bytes[4] !== undefined && bytes.length > 2048 && !startsWith(bytes, 'SQLite'))) {
      // Un .db qui n'est pas SQLite est presque toujours une table Paradox.
      return advice('paradox')
    }
    if (['bak', 'mdf', 'ldf', 'ndf'].includes(e) && !startsWith(bytes, 'SQLite')) {
      if (startsWith(bytes, 'TAPE') || ['mdf', 'ldf', 'ndf'].includes(e)) return advice('sqlserver')
    }
    if (['ibd', 'frm', 'myd', 'myi'].includes(e)) return advice('mysql')

    // Ancien Excel (.xls), Works, etc. : conteneur OLE
    if (startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0])) return { tables: await readWithSheetJs(bytes) }

    // dBase / FoxPro / Clipper
    if (e === 'dbf' || isDbf(bytes)) return { tables: await readWithSheetJs(bytes) }

    // Binaire inconnu : SheetJS reconnaît encore Lotus 1-2-3, Quattro Pro…
    if (isBinary(bytes)) {
      try {
        const tables = (await readWithSheetJs(bytes)).filter((t) => t.rows.length > 0)
        if (tables.length > 0) return { tables }
      } catch {
        // on tombe sur le message ci-dessous
      }
      return { error: 'Format de fichier inconnu : dans votre logiciel, exportez la liste des articles en Excel, CSV ou SQL, puis importez ce fichier.' }
    }

    // Texte
    const text = decodeText(bytes)
    const head = text.slice(0, 4000).trimStart()
    if (/<table[\s>]/i.test(head) || /urn:schemas-microsoft-com:office:spreadsheet/.test(head) || /^ID;P/.test(head)) {
      return { tables: await readWithSheetJs(new TextEncoder().encode(text)) }
    }
    return tablesFromText(fileName, text)
  } catch (err) {
    if (err instanceof Error && /password|mot de passe|encrypt/i.test(err.message)) {
      return { error: 'Fichier protégé par un mot de passe : retirez le mot de passe dans le logiciel d’origine, puis exportez de nouveau.' }
    }
    return { error: 'Fichier abîmé ou format non reconnu : dans votre logiciel, exportez la liste des articles en Excel, CSV ou SQL, puis importez ce fichier.' }
  }
}

function isBinary(bytes: Uint8Array): boolean {
  if (bytes[0] === 0xff || bytes[0] === 0xfe) return false // texte UTF-16
  const head = bytes.subarray(0, 4096)
  let zeros = 0
  for (const b of head) if (b === 0) zeros++
  return zeros > 8
}

/** En-tête dBase : version connue, date plausible, taille d'en-tête cohérente. */
function isDbf(b: Uint8Array): boolean {
  if (b.length < 65) return false
  const versions = [0x02, 0x03, 0x04, 0x05, 0x30, 0x31, 0x32, 0x43, 0x63, 0x83, 0x8b, 0xcb, 0xf5, 0xfb]
  const month = b[2]
  const day = b[3]
  const headerLen = b[8] | (b[9] << 8)
  return versions.includes(b[0]) && month >= 1 && month <= 12 && day >= 1 && day <= 31 && headerLen > 32 && headerLen < b.length && (headerLen - 33) % 32 === 0
}
