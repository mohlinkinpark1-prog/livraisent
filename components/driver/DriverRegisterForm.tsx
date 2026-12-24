'use client'

import { useState, useTransition } from 'react'
import { registerDriver } from '@/app/actions/driver'
import { errorBox, primaryButton } from '@/components/shop/boutique-ui'
import { VEHICLE_LABELS, VEHICLE_TYPES, type VehicleType } from '@/lib/driver/vehicles'
import { useT } from '@/components/i18n/LocaleProvider'

/** Inscription livreur : un client choisit son véhicule et devient livreur. */
export function DriverRegisterForm() {
  const t = useT()
  const [vehicle, setVehicle] = useState<VehicleType | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  return (
    <form
      className="card flex flex-col gap-4 p-4"
      onSubmit={(e) => {
        e.preventDefault()
        setError(null)
        startTransition(async () => {
          const result = await registerDriver({ vehicleType: vehicle ?? '' })
          if (result.error) setError(result.error)
        })
      }}
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-medium">{t('Votre véhicule')}</legend>
        <div className="grid grid-cols-2 gap-2">
          {VEHICLE_TYPES.map((v) => (
            <label
              key={v}
              className={`flex min-h-14 cursor-pointer items-center justify-center rounded-2xl border px-3 font-semibold has-focus-visible:outline-2 ${
                vehicle === v ? 'border-brand bg-brand text-brand-fg' : 'border-field-line bg-card'
              }`}
            >
              <input type="radio" name="vehicle" value={v} checked={vehicle === v} onChange={() => setVehicle(v)} className="sr-only" />
              {t(VEHICLE_LABELS[v])}
            </label>
          ))}
        </div>
      </fieldset>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        {t('Le client vous paie en espèces. Vous remettez sa part à la boutique.')}
      </p>
      {error && (
        <p role="alert" className={errorBox}>
          {t(error)}
        </p>
      )}
      <button type="submit" disabled={pending || !vehicle} className={`${primaryButton} min-h-12`}>
        {pending ? t('Inscription…') : t('Devenir livreur')}
      </button>
    </form>
  )
}
