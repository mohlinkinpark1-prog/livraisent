'use client'

import { Download, FileUp } from 'lucide-react'
import { useRef, useState, useTransition } from 'react'
import { importProducts, type ImportResult } from '@/app/actions/shop'
import { useT } from '@/components/i18n/LocaleProvider'
import { parseImportFile, toCsv, toJson, type ExportProduct, type ParsedImport } from '@/lib/shop/import'
import { errorBox } from './boutique-ui'

function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}

/** Sauvegarde (export) et import du catalogue, avec aperçu avant d'écrire quoi que ce soit. */
export function ProductImport({ shopName, products }: { shopName: string; products: ExportProduct[] }) {
  const t = useT()
  const input = useRef<HTMLInputElement>(null)
  const [fileName, setFileName] = useState<string | null>(null)
  const [parsed, setParsed] = useState<ParsedImport | null>(null)
  const [updateExisting, setUpdateExisting] = useState(true)
  const [result, setResult] = useState<ImportResult | null>(null)
  const [pending, start] = useTransition()

  const stamp = () => new Date().toISOString().slice(0, 10)

  async function onFile(file: File | undefined) {
    setResult(null)
    if (!file) return
    if (file.size > 5 * 1024 * 1024) {
      setFileName(file.name)
      setParsed({ items: [], errors: [{ line: 1, reason: t('Fichier trop lourd (5 Mo maximum)') }] })
      return
    }
    setFileName(file.name)
    setParsed(parseImportFile(file.name, await file.text()))
  }

  function reset() {
    setParsed(null)
    setFileName(null)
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
        {t('Fichier accepté : une sauvegarde Wassalli, ou un tableur enregistré en CSV avec au moins les colonnes « nom » et « prix ». Les produits déjà présents sont reconnus par leur nom : rien n’est créé en double.')}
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
        <input ref={input} type="file" accept=".csv,.txt,.json,text/csv,application/json" className="sr-only"
          onChange={(e) => void onFile(e.target.files?.[0])} />
      </label>

      {parsed && (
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
                  <li key={i}>{t('Ligne {n}', { n: e.line })}{e.name ? ` (${e.name})` : ''} : {t(e.reason)}</li>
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
                <li key={i}>{t('Ligne {n}', { n: e.line })}{e.name ? ` (${e.name})` : ''} : {t(e.reason)}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  )
}
