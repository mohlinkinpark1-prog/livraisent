'use client'

import { useState, useTransition } from 'react'
import { setProductPromo } from '@/app/actions/shop'
import { useT } from '@/components/i18n/LocaleProvider'
import { formatDzd } from '@/lib/money'
import type { MyProduct } from '@/lib/queries/boutique'
import { discountPct, promoActive } from '@/lib/shop/promo'
import { errorBox, inputClass, primaryButton, secondaryButton } from './boutique-ui'

/** Prix promo d'un produit, avec une date de fin facultative. */
export function PromoEditor({ product, onDone }: { product: MyProduct; onDone: () => void }) {
  const t = useT()
  const [price, setPrice] = useState(product.promo_price_dzd ? String(product.promo_price_dzd) : '')
  const [ends, setEnds] = useState(product.promo_ends_at ? product.promo_ends_at.slice(0, 10) : '')
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const value = Number(price)
  const preview = Number.isInteger(value) && value > 0 && value < product.price_dzd ? discountPct({ price_dzd: product.price_dzd, promo_price_dzd: value }) : null

  function run(promoPriceDzd: number | null) {
    setError(null)
    // Fin de la promo : à la fin de la journée choisie, heure d'Alger
    const promoEndsAt = promoPriceDzd !== null && ends ? `${ends}T23:59:00+01:00` : null
    startTransition(async () => {
      const res = await setProductPromo(product.id, { promoPriceDzd, promoEndsAt })
      if (res.error) setError(res.error)
      else onDone()
    })
  }

  return (
    <div className="flex flex-col gap-2 rounded-xl bg-red-50 p-3 text-sm dark:bg-red-950/40">
      <p className="font-medium">{t('Promotion · prix normal {price}', { price: formatDzd(product.price_dzd, t) })}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="flex flex-col gap-1">
          {t('Prix promo (DA)')}
          <input type="number" inputMode="numeric" min={1} max={product.price_dzd - 1} value={price} onChange={(e) => setPrice(e.target.value)} className={inputClass} />
        </label>
        <label className="flex flex-col gap-1">
          {t('Jusqu’au (facultatif)')}
          <input type="date" value={ends} onChange={(e) => setEnds(e.target.value)} className={inputClass} />
        </label>
      </div>
      {preview !== null && <p className="text-red-700 dark:text-red-300">{t('Réduction de {pct} %', { pct: preview })}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={pending || preview === null} onClick={() => run(value)} className={primaryButton}>
          {t('Enregistrer la promo')}
        </button>
        {promoActive(product) && (
          <button type="button" disabled={pending} onClick={() => run(null)} className={secondaryButton}>
            {t('Retirer la promo')}
          </button>
        )}
        <button type="button" disabled={pending} onClick={onDone} className={secondaryButton}>
          {t('Annuler')}
        </button>
      </div>
      {error && (
        <p role="alert" className={errorBox}>
          {t(error)}
        </p>
      )}
    </div>
  )
}
