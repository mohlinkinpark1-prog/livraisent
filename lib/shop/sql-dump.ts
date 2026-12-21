/**
 * Lecture d'une sauvegarde SQL en texte (.sql) : MySQL / MariaDB (mysqldump,
 * phpMyAdmin), PostgreSQL (pg_dump, avec INSERT ou COPY), SQLite (.dump) ou
 * SQL Server (scripts « Générer les scripts »). On n'exécute rien : on relit
 * seulement les CREATE TABLE (noms de colonnes) et les données insérées.
 */

import type { ImportRow, ImportTable } from './import'

const MAX_ROWS = 5000

/** Dernier élément d'un nom qualifié, sans `…`, "…" ni […]. */
function unquoteName(raw: string): string {
  const parts = raw.trim().split('.')
  return parts[parts.length - 1].replace(/^[`"[]|[`"\]]$/g, '')
}

/** Découpe « a, b, c » au premier niveau (hors parenthèses et guillemets). */
function splitTopLevel(s: string): string[] {
  const out: string[] = []
  let depth = 0
  let quote: string | null = null
  let cur = ''
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (quote) {
      cur += c
      if (c === '\\' && quote === "'") {
        cur += s[++i] ?? ''
      } else if (c === quote) quote = null
    } else if (c === "'" || c === '"' || c === '`') {
      quote = c
      cur += c
    } else if (c === '(') {
      depth++
      cur += c
    } else if (c === ')') {
      depth--
      cur += c
    } else if (c === ',' && depth === 0) {
      out.push(cur)
      cur = ''
    } else cur += c
  }
  if (cur.trim()) out.push(cur)
  return out
}

const CONSTRAINT = /^(primary|unique|key|index|constraint|foreign|check|fulltext|spatial|period)\b/i

function createTables(sql: string): Map<string, string[]> {
  const tables = new Map<string, string[]>()
  const re = /create\s+(?:temporary\s+)?table\s+(?:if\s+not\s+exists\s+)?([`"[\]\w.$]+)\s*\(/gi
  for (let m = re.exec(sql); m; m = re.exec(sql)) {
    // Corps entre la parenthèse ouvrante et sa fermante
    let depth = 1
    let i = re.lastIndex
    let quote: string | null = null
    for (; i < sql.length && depth > 0; i++) {
      const c = sql[i]
      if (quote) {
        if (c === quote) quote = null
      } else if (c === "'" || c === '"' || c === '`') quote = c
      else if (c === '(') depth++
      else if (c === ')') depth--
    }
    const body = sql.slice(re.lastIndex, i - 1)
    const columns = splitTopLevel(body)
      .map((part) => part.trim())
      .filter((part) => part && !CONSTRAINT.test(part))
      .map((part) => unquoteName(/^([`"[][^`"\]]+[`"\]]|[\w$]+)/.exec(part)?.[1] ?? ''))
      .filter(Boolean)
    tables.set(unquoteName(m[1]).toLowerCase(), columns)
  }
  return tables
}

/** Une valeur SQL littérale : 'texte', N'texte', 12.5, NULL, TRUE… */
function literal(raw: string): unknown {
  let s = raw.trim()
  // SQL Server : CAST(900.00 AS Decimal(18, 2)), CONVERT(…)
  const cast = /^cast\s*\(([\s\S]*)\s+as\s+[\w\s(),]+\)$/i.exec(s)
  if (cast) s = cast[1].trim()
  if (/^null$/i.test(s)) return ''
  if (/^true$/i.test(s)) return true
  if (/^false$/i.test(s)) return false
  const q = /^[nNeE]?'([\s\S]*)'$/.exec(s)
  if (q) {
    return q[1]
      .replace(/''/g, "'")
      .replace(/\\(.)/g, (_, c: string) => ({ n: '\n', r: '\r', t: '\t', 0: '' })[c] ?? c)
  }
  const n = Number(s)
  return Number.isFinite(n) && s !== '' ? n : s.replace(/^[`"]|[`"]$/g, '')
}

/** Valeurs d'un INSERT : (…),(…) jusqu'au « ; » hors guillemets. */
function tuples(sql: string, start: number): { rows: unknown[][]; end: number } {
  const rows: unknown[][] = []
  let i = start
  while (i < sql.length) {
    while (i < sql.length && /[\s,]/.test(sql[i])) i++
    if (sql[i] !== '(') break
    let depth = 0
    let quote: string | null = null
    const from = i
    for (; i < sql.length; i++) {
      const c = sql[i]
      if (quote) {
        if (c === '\\' && quote === "'") i++
        else if (c === quote) {
          if (sql[i + 1] === quote) i++
          else quote = null
        }
      } else if (c === "'" || c === '"') quote = c
      else if (c === '(') depth++
      else if (c === ')' && --depth === 0) break
    }
    rows.push(splitTopLevel(sql.slice(from + 1, i)).map(literal))
    i++
  }
  return { rows, end: i }
}

export function looksLikeSqlDump(text: string): boolean {
  return /\b(insert\s+(?:into\s+)?[`"[\w]|create\s+table|copy\s+[\w."]+.*from\s+stdin)\b/i.test(text.slice(0, 2_000_000))
}

/** Une table par nom, avec ses lignes insérées. */
export function sqlDumpTables(sql: string): ImportTable[] {
  const schema = createTables(sql)
  const data = new Map<string, { headers: string[]; rows: ImportRow[] }>()
  const target = (name: string, cols: string[] | null) => {
    const key = unquoteName(name).toLowerCase()
    let t = data.get(key)
    if (!t) {
      t = { headers: cols ?? schema.get(key) ?? [], rows: [] }
      data.set(key, t)
    }
    return { key, t }
  }

  const insert = /insert\s+(?:ignore\s+)?(?:into\s+)?([`"[\]\w.$]+)\s*(\(([^)]*)\))?\s*values\s*/gi
  for (let m = insert.exec(sql); m; m = insert.exec(sql)) {
    const cols = m[3] ? splitTopLevel(m[3]).map(unquoteName) : null
    const { t } = target(m[1], cols)
    const { rows, end } = tuples(sql, insert.lastIndex)
    for (const cells of rows) {
      if (t.rows.length >= MAX_ROWS) break
      // INSERT avec une autre liste de colonnes : on range par nom.
      const ordered = cols && cols.join() !== t.headers.join() ? t.headers.map((h) => cells[cols.indexOf(h)] ?? '') : cells
      t.rows.push({ line: t.rows.length + 1, cells: ordered })
    }
    insert.lastIndex = Math.max(end, insert.lastIndex)
  }

  // PostgreSQL : COPY nom (col, …) FROM stdin; puis lignes séparées par tabulation, fin « \. »
  const copy = /copy\s+([\w."$]+)\s*(?:\(([^)]*)\))?\s+from\s+stdin[^;]*;\r?\n/gi
  for (let m = copy.exec(sql); m; m = copy.exec(sql)) {
    const cols = m[2] ? splitTopLevel(m[2]).map(unquoteName) : null
    const { t } = target(m[1], cols)
    const endMark = sql.indexOf('\n\\.', copy.lastIndex)
    const block = sql.slice(copy.lastIndex, endMark < 0 ? undefined : endMark)
    for (const line of block.split(/\r?\n/)) {
      if (!line || t.rows.length >= MAX_ROWS) continue
      const cells = line.split('\t').map((v) => (v === '\\N' ? '' : v.replace(/\\t/g, '\t').replace(/\\n/g, '\n').replace(/\\\\/g, '\\')))
      t.rows.push({ line: t.rows.length + 1, cells })
    }
    if (endMark >= 0) copy.lastIndex = endMark
  }

  return [...data.entries()]
    .filter(([, t]) => t.rows.length > 0)
    .map(([name, t]) => {
      const width = Math.max(t.headers.length, ...t.rows.map((r) => r.cells.length))
      const headers = Array.from({ length: width }, (_, i) => t.headers[i] ?? `colonne${i + 1}`)
      return { name, headers, rows: t.rows }
    })
}
