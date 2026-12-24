'use client'

import { useT } from '@/components/i18n/LocaleProvider'
import { formatKm } from '@/lib/geo/distance'
import { formatDzd } from '@/lib/money'
import { suggestedFee } from '@/lib/orders/fee'
import type { DeliveryFeeRange } from '@/lib/queries/settings'

/** Prix valable, ou null si la saisie sort de la fourchette. */
export function parseFee(input: string, range: DeliveryFeeRange): number | null {
  const fee = Number(input)
  return input.trim() !== '' && Number.isInteger(fee) && fee >= range.minDzd && fee <= range.maxDzd ? fee : null
}

/** Prix de livraison proposé : prérempli avec le prix conseillé pour la distance. */
export function FeeField({ label, range, km, value, onChange }: {
  label: string
  range: DeliveryFeeRange
  /** Km du trajet ; null ou absent = pas encore connu. */
  km?: number | null
  value: string
  onChange: (value: string) => void
}) {
  const t = useT()
  const values = {
    suggested: formatDzd(suggestedFee(range, km ?? null), t),
    min: formatDzd(range.minDzd, t),
    max: formatDzd(range.maxDzd, t),
  }
  return (
    <div className="flex flex-col gap-1">
      <label className="flex flex-col gap-1 text-sm">
        {label}
        <input
          type="number"
          inputMode="numeric"
          min={range.minDzd}
          max={range.maxDzd}
          step={10}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={parseFee(value, range) === null}
          className="border bg-surface px-4 py-3 text-base tabular-nums"
        />
      </label>
      <p className="text-sm text-zinc-500">
        {km != null
          ? t('Prix conseillé pour {km} : {suggested} (entre {min} et {max}).', { ...values, km: formatKm(km, t) })
          : t('Prix conseillé : {suggested} (entre {min} et {max}).', values)}
      </p>
    </div>
  )
}
