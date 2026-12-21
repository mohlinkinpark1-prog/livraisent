'use client'

import { RotateCcw } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { reorder } from '@/app/actions/reorder'
import { useT } from '@/components/i18n/LocaleProvider'
import { loadCart, saveCart } from '@/lib/cart'

/** Remet les produits d'une ancienne commande dans le panier, aux prix du jour. */
export function ReorderButton({ orderId }: { orderId: string }) {
  const t = useT()
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  function run() {
    const current = loadCart()
    if (current && current.lines.length > 0 && !window.confirm(t('Votre panier actuel sera remplacé. Continuer ?'))) return
    setError(null)
    startTransition(async () => {
      const res = await reorder(orderId)
      if ('error' in res) return setError(res.error)
      saveCart(res.cart)
      const q = res.missing.length ? `?indisponibles=${encodeURIComponent(res.missing.join(', '))}` : ''
      router.push(`/cart${q}`)
    })
  }

  return (
    <div className="flex flex-col gap-2">
      <button type="button" onClick={run} disabled={pending} className="btn-primary min-h-12 gap-2">
        <RotateCcw aria-hidden className="h-5 w-5" />
        {pending ? t('Préparation…') : t('Recommander')}
      </button>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {t(error)}
        </p>
      )}
    </div>
  )
}
