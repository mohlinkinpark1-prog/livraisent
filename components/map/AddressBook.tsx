'use client'

import { Bookmark, MapPin } from 'lucide-react'
import { useState, useTransition, type ReactNode } from 'react'
import { saveAddress } from '@/app/actions/addresses'
import type { AddressValue } from '@/components/map/AddressPicker'
import { useT } from '@/components/i18n/LocaleProvider'
import type { SavedAddress } from '@/lib/queries/addresses'

const SUGGESTED = ['Maison', 'Travail']

/** Autour du choix d'adresse : les adresses enregistrées, puis « Enregistrer cette adresse ». */
export function AddressBook({
  saved,
  value,
  onPick,
  onSaved,
  children,
}: {
  /** null : personne n'est connecté, rien n'est proposé. */
  saved: SavedAddress[] | null
  value: AddressValue | null
  onPick: (v: AddressValue) => void
  onSaved: (list: SavedAddress[]) => void
  children: ReactNode
}) {
  const t = useT()
  const [naming, setNaming] = useState(false)
  const [label, setLabel] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  if (!saved) return children

  const same = (a: SavedAddress) => value !== null && a.lat === value.lat && a.lng === value.lng

  function save() {
    if (!value) return
    setError(null)
    startTransition(async () => {
      const result = await saveAddress({ label, address: value.address, lat: value.lat, lng: value.lng })
      if ('error' in result) return setError(result.error)
      onSaved([...saved!.filter((a) => a.id !== result.saved.id), result.saved])
      setNaming(false)
      setLabel('')
    })
  }

  return (
    <>
      {saved.length > 0 && (
        <ul aria-label={t('Mes adresses')} className="flex flex-wrap gap-2">
          {saved.map((a) => (
            <li key={a.id}>
              <button
                type="button"
                aria-pressed={same(a)}
                onClick={() => onPick({ address: a.address, lat: a.lat, lng: a.lng })}
                className={`inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold ${same(a) ? 'bg-brand text-brand-fg' : 'neu-inset'}`}
              >
                <MapPin aria-hidden className="h-4 w-4" />
                <bdi>{SUGGESTED.includes(a.label) ? t(a.label) : a.label}</bdi>
              </button>
            </li>
          ))}
        </ul>
      )}
      {children}
      {value && !saved.some(same) && !naming && (
        <button type="button" onClick={() => setNaming(true)} className="inline-flex min-h-11 items-center gap-2 self-start text-sm text-link underline">
          <Bookmark aria-hidden className="h-4 w-4" />
          {t('Enregistrer cette adresse')}
        </button>
      )}
      {value && naming && (
        <div className="card flex flex-col gap-3 p-4 text-sm">
          <label className="flex flex-col gap-1">
            {t('Nom de l’adresse')}
            <input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={40} className="border bg-surface px-4 py-2 text-base" />
          </label>
          <div className="flex flex-wrap gap-2">
            {SUGGESTED.map((s) => (
              <button key={s} type="button" onClick={() => setLabel(s)} className="neu-inset min-h-11 rounded-full px-4">
                {t(s)}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={save} disabled={pending || !label.trim()} className="btn-primary min-h-11">
              {pending ? t('Enregistrement…') : t('Enregistrer')}
            </button>
            <button type="button" onClick={() => setNaming(false)} className="btn-ghost min-h-11">
              {t('Annuler')}
            </button>
          </div>
          {error && (
            <p role="alert" className="text-red-700 dark:text-red-300">
              {t(error)}
            </p>
          )}
        </div>
      )}
    </>
  )
}
