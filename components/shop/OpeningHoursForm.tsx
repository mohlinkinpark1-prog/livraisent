'use client'

import { useState, useTransition } from 'react'
import { setOpeningHours } from '@/app/actions/shop'
import { useT } from '@/components/i18n/LocaleProvider'
import { DAY_NAMES, WEEK_ORDER, type OpeningHours } from '@/lib/shop/hours'
import { errorBox, inputClass, primaryButton, secondaryButton } from './boutique-ui'

const DEFAULT_DAY = { open: '08:00', close: '20:00' }
// Par défaut : ouvert tous les jours sauf le vendredi

/** Horaires de la semaine : un créneau par jour, ou fermé. */
export function OpeningHoursForm({ initial }: { initial: OpeningHours | null }) {
  const t = useT()
  const [enabled, setEnabled] = useState(initial !== null)
  const [days, setDays] = useState<OpeningHours>(initial ?? [DEFAULT_DAY, DEFAULT_DAY, DEFAULT_DAY, DEFAULT_DAY, DEFAULT_DAY, null, DEFAULT_DAY])
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [pending, startTransition] = useTransition()

  function update(d: number, value: OpeningHours[number]) {
    setSaved(false)
    setDays((prev) => prev.map((x, i) => (i === d ? value : x)))
  }

  function save(hours: OpeningHours | null) {
    setError(null)
    setSaved(false)
    startTransition(async () => {
      const res = await setOpeningHours(hours)
      if (res.error) setError(res.error)
      else setSaved(true)
    })
  }

  return (
    <section className="card flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold">{t('Heures d’ouverture')}</h2>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => {
              setEnabled(e.target.checked)
              setSaved(false)
              if (!e.target.checked) save(null)
            }}
          />
          {t('Fermer automatiquement en dehors des horaires')}
        </label>
      </div>
      {!enabled ? (
        <p className="text-sm text-zinc-500">{t('Sans horaires, seul le bouton « Ouverte / Fermée » compte.')}</p>
      ) : (
        <>
          <ul className="flex flex-col gap-2">
            {WEEK_ORDER.map((d) => {
              const day = days[d]
              return (
                <li key={d} className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
                  <span className="w-20 font-medium">{t(DAY_NAMES[d])}</span>
                  <label className="flex items-center gap-1.5">
                    <input type="checkbox" checked={day !== null} onChange={(e) => update(d, e.target.checked ? DEFAULT_DAY : null)} />
                    {t('Ouvert')}
                  </label>
                  {day ? (
                    <span className="flex items-center gap-1.5">
                      <input
                        type="time"
                        aria-label={t('Ouverture')}
                        value={day.open}
                        onChange={(e) => update(d, { ...day, open: e.target.value })}
                        className={`${inputClass} w-auto min-w-0 px-2 py-1`}
                      />
                      –
                      <input
                        type="time"
                        aria-label={t('Fermeture')}
                        value={day.close}
                        onChange={(e) => update(d, { ...day, close: e.target.value })}
                        className={`${inputClass} w-auto min-w-0 px-2 py-1`}
                      />
                    </span>
                  ) : (
                    <span className="text-zinc-500">{t('Fermé')}</span>
                  )}
                </li>
              )
            })}
          </ul>
          <p className="text-xs text-zinc-500">{t('Une fermeture après minuit est possible (ex. 18:00 – 02:00).')}</p>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" disabled={pending} onClick={() => save(days)} className={primaryButton}>
              {pending ? t('Enregistrement…') : t('Enregistrer les horaires')}
            </button>
            <button
              type="button"
              disabled={pending}
              className={secondaryButton}
              onClick={() => {
                const mon = days[1] ?? DEFAULT_DAY
                setDays((prev) => prev.map((x) => (x === null ? x : { ...mon })))
                setSaved(false)
              }}
            >
              {t('Copier le lundi sur les jours ouverts')}
            </button>
            {saved && <span className="text-sm text-link">{t('Enregistré')}</span>}
          </div>
        </>
      )}
      {error && (
        <p role="alert" className={errorBox}>
          {t(error)}
        </p>
      )}
    </section>
  )
}
