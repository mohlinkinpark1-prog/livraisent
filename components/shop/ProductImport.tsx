'use client'

import { Download, FileUp } from 'lucide-react'
import { useMemo, useRef, useState, useTransition } from 'react'
import { importProducts, type ImportResult } from '@/app/actions/shop'
import { useT } from '@/components/i18n/LocaleProvider'
import {
  detectMapping,
  parseTable,
  rankTables,
  toCsv,
  toJson,
  type Column,
  type ColumnMapping,
  type ExportProduct,
  type ImportTable,
  type ParsedImport,
} from '@/lib/shop/import'
import { readImportBytes } from '@/lib/shop/read-file'
import { errorBox } from './boutique-ui'

/** Premier exemple non vide d'une colonne, pour s'y retrouver dans la liste. */
function sampleOf(table: ImportTable, col: number): string {
  for (const r of table.rows.slice(0, 20)) {
    const v = r.cells[col]
    const s = typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : ''
    if (s) return ` · ${s.length > 24 ? s.slice(0, 24) + '…' : s}`
  }
  return ''
}

function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}

const TEXT_LIMIT = 5 * 1024 * 1024
const BINARY_LIMIT = 60 * 1024 * 1024

/** Colonnes proposées au commerçant, dans l'ordre affiché. */
const COLUMN_LABELS: [Column, string][] = [
  ['name', 'Nom du produit'],
  ['price_dzd', 'Prix de vente'],
  ['is_available', 'Stock ou disponibilité'],
  ['description', 'Description'],
  ['image_url', 'Image'],
  ['active', 'Produit actif'],
]

/** Sauvegarde (export) et import du catalogue, avec aperçu avant d'écrire quoi que ce soit. */
export function ProductImport({ shopName, products }: { shopName: string; products: ExportProduct[] }) {
  const t = useT()
  const input = useRef<HTMLInputElement>(null)
  const [fileName, setFileName] = useState<string | null>(null)
  const [tables, setTables] = useState<ImportTable[]>([])
  const [tableIndex, setTableIndex] = useState(0)
  const [mapping, setMapping] = useState<ColumnMapping>({})
  const [readError, setReadError] = useState<string | null>(null)
  const [reading, setReading] = useState(false)
  const [updateExisting, setUpdateExisting] = useState(true)
  const [result, setResult] = useState<ImportResult | null>(null)
  const [pending, start] = useTransition()

  const stamp = () => new Date().toISOString().slice(0, 10)
  const table = tables[tableIndex] as ImportTable | undefined
  const parsed: ParsedImport | null = useMemo(
    () => (readError ? { items: [], errors: [{ line: 1, reason: readError }] } : table ? parseTable(table, mapping) : null),
    [readError, table, mapping],
  )

  function chooseTable(i: number, list = tables) {
    setTableIndex(i)
    setMapping(list[i] ? detectMapping(list[i]) : {})
  }

  async function onFile(file: File | undefined) {
    setResult(null)
    setTables([])
    setReadError(null)
    if (!file) return
    setFileName(file.name)
    const binary = !/\.(csv|txt|tsv|json)$/i.test(file.name)
    if (file.size > (binary ? BINARY_LIMIT : TEXT_LIMIT)) {
      setReadError(binary ? 'Fichier trop lourd (60 Mo maximum)' : 'Fichier trop lourd (5 Mo maximum)')
      return
    }
    setReading(true)
    try {
      const bytes = new Uint8Array(await file.arrayBuffer())
      const r = await readImportBytes(file.name, bytes, {
        sqlite: async (b) => (await import('@/lib/shop/sqlite')).readSqliteInBrowser(b),
      })
      if ('error' in r) return setReadError(r.error)
      const ranked = rankTables(r.tables)
      if (ranked.length === 0) return setReadError('Le fichier est vide')
      setTables(ranked)
      chooseTable(0, ranked)
    } catch {
      setReadError('Lecture du fichier impossible')
    } finally {
      setReading(false)
    }
  }

  function setColumn(column: Column, value: string) {
    setMapping((m) => {
      const next = { ...m }
      const col = value === '' ? undefined : Number(value)
      // Une colonne ne sert qu'une fois : on la retire de l'information qui l'utilisait.
      for (const k of Object.keys(next) as Column[]) if (col !== undefined && next[k] === col) delete next[k]
      if (col === undefined) delete next[column]
      else next[column] = col
      return next
    })
  }

  function reset() {
    setTables([])
    setReadError(null)
    setFileName(null)
    setMapping({})
    if (input.current) input.current.value = ''
  }

  function submit() {
    if (!parsed || parsed.items.length === 0) return
    start(async () => {
      const r = await importProducts(parsed.items, updateExisting)
      setResult(r)
      if (!r.error) reset()
    })
  }

  return (
    <section aria-labelledby="import" className="card flex flex-col gap-3 p-4">
      <h2 id="import" className="font-medium">
        {t('Importer ou sauvegarder mes produits')}
      </h2>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        {t('Presque toutes les sauvegardes sont acceptées, même anciennes : Excel (.xls, .xlsx), LibreOffice, CSV, JSON, XML, SQL, Access, dBase, SQLite, et même dans un .zip. Les colonnes sont reconnues automatiquement et vous voyez l’aperçu avant d’importer. Les produits déjà présents sont reconnus par leur nom : rien n’est créé en double.')}
      </p>

      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-ghost min-h-10 text-sm" disabled={products.length === 0}
          onClick={() => download(`produits-${stamp()}.csv`, toCsv(products), 'text/csv;charset=utf-8')}>
          <Download aria-hidden className="h-4 w-4" />
          {t('Sauvegarde Excel (CSV)')}
        </button>
        <button type="button" className="btn-ghost min-h-10 text-sm" disabled={products.length === 0}
          onClick={() => download(`produits-${stamp()}.json`, toJson(shopName, products, new Date().toISOString()), 'application/json')}>
          <Download aria-hidden className="h-4 w-4" />
          {t('Sauvegarde complète (JSON)')}
        </button>
      </div>

      <label className="btn-primary min-h-11 cursor-pointer self-start text-sm">
        <FileUp aria-hidden className="h-4 w-4" />
        {t('Choisir un fichier à importer')}
        <input ref={input} type="file" className="sr-only" disabled={reading}
          onChange={(e) => void onFile(e.target.files?.[0])} />
      </label>

      {reading && (
        <p role="status" className="text-sm text-zinc-600 dark:text-zinc-400">
          {t('Lecture du fichier…')}
        </p>
      )}

      {parsed && !reading && (
        <div className="neu-inset flex flex-col gap-3 rounded-2xl p-3 text-sm">
          <p className="font-medium">
            {fileName} ·{' '}
            {parsed.items.length > 0
              ? t('{n} produit(s) prêt(s) à importer', { n: parsed.items.length })
              : t('aucun produit lisible')}
          </p>
          {parsed.items.length === 0 && (
            <ul role="alert" className="flex flex-col gap-0.5 text-red-700 dark:text-red-300">
              {parsed.errors.slice(0, 5).map((e, i) => (
                <li key={i}>{t(e.reason)}</li>
              ))}
            </ul>
          )}
          {table && (
            <details open={!!parsed.missing} className="flex flex-col gap-2">
              <summary className="cursor-pointer text-link">
                {parsed.missing ? t('Choisir les colonnes') : t('Colonnes reconnues automatiquement (modifier)')}
              </summary>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {tables.length > 1 && (
                  <label className="flex flex-col gap-1 sm:col-span-2">
                    <span className="text-zinc-600 dark:text-zinc-400">{t('Feuille ou table')}</span>
                    <select value={tableIndex} onChange={(e) => chooseTable(Number(e.target.value))}>
                      {tables.map((tb, i) => (
                        <option key={i} value={i}>
                          {tb.name} ({t('{n} ligne(s)', { n: tb.rows.length })})
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {COLUMN_LABELS.map(([column, label]) => (
                  <label key={column} className="flex flex-col gap-1">
                    <span className="text-zinc-600 dark:text-zinc-400">
                      {t(label)}
                      {column === 'name' || column === 'price_dzd' ? ' *' : ''}
                    </span>
                    <select value={mapping[column] ?? ''} onChange={(e) => setColumn(column, e.target.value)}
                      aria-invalid={parsed.missing?.includes(column as 'name' | 'price_dzd') || undefined}>
                      <option value="">{t('— aucune —')}</option>
                      {table.headers.map((h, i) => (
                        <option key={i} value={i}>
                          {h || t('Colonne {n}', { n: i + 1 })}
                          {sampleOf(table, i)}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            </details>
          )}
          {parsed.items.length > 0 && (
            <ul className="flex flex-col gap-1">
              {parsed.items.slice(0, 5).map((it) => (
                <li key={it.name} className="flex justify-between gap-2">
                  <span className="truncate">{it.name}{it.is_available === false ? ` · ${t('rupture')}` : ''}</span>
                  <span className="tabular-nums">{it.price_dzd} DA</span>
                </li>
              ))}
              {parsed.items.length > 5 && <li className="text-zinc-500">{t('et {n} autre(s)…', { n: parsed.items.length - 5 })}</li>}
            </ul>
          )}
          {parsed.items.length > 0 && parsed.errors.length > 0 && (
            <details>
              <summary className="cursor-pointer text-amber-800 dark:text-amber-300">
                {t('{n} ligne(s) ignorée(s)', { n: parsed.errors.length })}
              </summary>
              <ul className="mt-1 flex flex-col gap-0.5 text-zinc-600 dark:text-zinc-400">
                {parsed.errors.slice(0, 50).map((e, i) => (
                  <li key={i}>{e.line > 0 && <>{t('Ligne {n}', { n: e.line })}{e.name ? ` (${e.name})` : ''} : </>}{t(e.reason)}</li>
                ))}
              </ul>
            </details>
          )}
          {parsed.items.length > 0 && (
            <>
              <fieldset className="flex flex-col gap-1">
                <legend className="mb-1 font-medium">{t('Produits déjà dans ma boutique')}</legend>
                <label className="flex items-center gap-2">
                  <input type="radio" className="accent-accent" name="mode" checked={updateExisting} onChange={() => setUpdateExisting(true)} />
                  {t('Mettre à jour leur prix, description et disponibilité')}
                </label>
                <label className="flex items-center gap-2">
                  <input type="radio" className="accent-accent" name="mode" checked={!updateExisting} onChange={() => setUpdateExisting(false)} />
                  {t('Ne pas y toucher, ajouter seulement les nouveaux')}
                </label>
              </fieldset>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn-primary min-h-10 text-sm" disabled={pending} onClick={submit}>
                  {pending ? t('Import en cours…') : t('Importer {n} produit(s)', { n: parsed.items.length })}
                </button>
                <button type="button" className="btn-ghost min-h-10 text-sm" disabled={pending} onClick={reset}>
                  {t('Annuler')}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {result?.error && <p role="alert" className={errorBox}>{t(result.error)}</p>}
      {result && !result.error && (
        <div role="status" className="rounded-2xl bg-emerald-50 p-3 text-sm text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
          <p className="font-medium">{t('Import terminé')}</p>
          <p>
            {t('{c} ajouté(s), {u} mis à jour, {s} inchangé(s)', { c: result.created ?? 0, u: result.updated ?? 0, s: result.unchanged ?? 0 })}
          </p>
          {result.skipped && result.skipped.length > 0 && (
            <ul className="mt-1">
              {result.skipped.slice(0, 20).map((e, i) => (
                <li key={i}>{e.line > 0 && <>{t('Ligne {n}', { n: e.line })}{e.name ? ` (${e.name})` : ''} : </>}{t(e.reason)}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  )
}
