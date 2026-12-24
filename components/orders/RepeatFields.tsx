'use client'

import { useT } from '@/components/i18n/LocaleProvider'
import { REPEAT_DAYS, type Repeat } from '@/lib/recurring'

/** Jours de la semaine et heure d'envoi à la boutique. */
export function RepeatFields({ value, onChange }: { value: Repeat; onChange: (v: Repeat) => void }) {
  const t = useT()
  return (
    <>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm">{t('Quels jours')}</legend>
        <div className="flex flex-wrap gap-2">
          {REPEAT_DAYS.map((d) => {
            const on = value.days.includes(d.iso)
            return (
              <button
                key={d.iso}
                type="button"
                aria-pressed={on}
                onClick={() => onChange({ ...value, days: on ? value.days.filter((x) => x !== d.iso) : [...value.days, d.iso].sort() })}
                className={`min-h-11 rounded-full px-4 text-sm font-semibold ${on ? 'bg-brand text-brand-fg' : 'neu-inset'}`}
              >
                {t(d.name)}
              </button>
            )
          })}
        </div>
      </fieldset>
      <label className="flex flex-col gap-1 text-sm">
        {t('Heure d’envoi à la boutique')}
        <input type="time" required value={value.time} onChange={(e) => onChange({ ...value, time: e.target.value })} className="border bg-surface px-4 py-3 text-base" />
      </label>
    </>
  )
}
