/**
 * Lecture de la base SQLite d'un logiciel de caisse (ex. une sauvegarde NexusPro
 * « nexus_auto_….db »), entièrement dans le navigateur : rien n'est envoyé au serveur
 * avant que le commerçant ait vu l'aperçu.
 *
 * sql.js (SQLite compilé en WebAssembly) est copié dans public/sqljs par
 * scripts/copy-public-assets.mjs et chargé seulement quand on choisit un .db.
 */

import type { ImportTable } from './import'

/** Le strict nécessaire de l'API sql.js. */
export type SqlDatabase = {
  exec(sql: string): { columns: string[]; values: unknown[][] }[]
  close(): void
}
type SqlJs = { Database: new (data: Uint8Array) => SqlDatabase }
type InitSqlJs = (config: { locateFile: (file: string) => string }) => Promise<SqlJs>

const ROW_LIMIT = 5000

const quote = (name: string) => `"${name.replace(/"/g, '""')}"`

/** Chaque table (et vue) de la base, avec ses colonnes comme en-têtes. */
export function tablesFromDatabase(db: SqlDatabase): ImportTable[] {
  const names = db.exec(
    "SELECT name FROM sqlite_master WHERE type IN ('table','view') AND name NOT LIKE 'sqlite_%' ORDER BY name",
  )[0]?.values.map((v) => String(v[0])) ?? []
  const tables: ImportTable[] = []
  for (const name of names) {
    let result
    try {
      result = db.exec(`SELECT * FROM ${quote(name)} LIMIT ${ROW_LIMIT}`)[0]
    } catch {
      continue // vue cassée, table virtuelle…
    }
    if (!result || result.values.length === 0) continue
    const rows = result.values.map((values, i) => ({
      line: i + 1,
      cells: values.map((v) => (v instanceof Uint8Array ? '' : v)),
    }))
    tables.push({ name, headers: result.columns, rows })
  }
  return tables
}

let loading: Promise<SqlJs> | null = null

function loadSqlJs(): Promise<SqlJs> {
  loading ??= new Promise<SqlJs>((resolve, reject) => {
    const w = window as unknown as { initSqlJs?: InitSqlJs }
    const start = () => w.initSqlJs!({ locateFile: (f) => `/sqljs/${f}` }).then(resolve, reject)
    if (w.initSqlJs) return void start()
    const script = document.createElement('script')
    script.src = '/sqljs/sql-wasm.js'
    script.async = true
    script.onload = start
    script.onerror = () => reject(new Error('sql.js'))
    document.head.appendChild(script)
  }).catch((e) => {
    loading = null
    throw e
  })
  return loading
}

/** Lit une base .db dans le navigateur. */
export async function readSqliteInBrowser(bytes: Uint8Array): Promise<ImportTable[]> {
  const SQL = await loadSqlJs()
  const db = new SQL.Database(bytes)
  try {
    return tablesFromDatabase(db)
  } finally {
    db.close()
  }
}
