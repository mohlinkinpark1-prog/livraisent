'use client'

import { Camera, Check } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { recordPurchase } from '@/app/actions/driver'
import { compressPhoto } from '@/lib/driver/documents'
import { RECEIPTS_BUCKET, receiptPath } from '@/lib/errand/purchase'
import { formatDzd } from '@/lib/money'
import { createBrowserClient } from '@/lib/supabase/client'
import { useT } from '@/components/i18n/LocaleProvider'

/** Le livreur photographie le ticket de caisse puis saisit le montant, avant de partir livrer. */
export function PurchaseForm({ orderId, budgetDzd, list }: { orderId: string; budgetDzd: number; list: string | null }) {
  const t = useT()
  const router = useRouter()
  const [photoDone, setPhotoDone] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [amount, setAmount] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  async function upload(file: File | undefined) {
    if (!file) return
    setError(null)
    setUploading(true)
    try {
      const photo = await compressPhoto(file)
      const { error: upErr } = await createBrowserClient()
        .storage.from(RECEIPTS_BUCKET)
        .upload(receiptPath(orderId), photo, { contentType: 'image/jpeg', upsert: true })
      if (upErr) setError(t('La photo n’a pas pu être envoyée, réessayez'))
      else setPhotoDone(true)
    } catch {
      setError(t('Photo illisible, reprenez-la'))
    } finally {
      setUploading(false)
    }
  }

  function submit() {
    const value = Number(amount)
    if (!photoDone) return setError(t('Ajoutez la photo du ticket de caisse'))
    if (!Number.isInteger(value) || value < 1) return setError(t('Indiquez le montant du ticket en dinars'))
    if (value > budgetDzd) return setError(t('Le montant dépasse le budget du client ({budget})', { budget: formatDzd(budgetDzd) }))
    setError(null)
    startTransition(async () => {
      const result = await recordPurchase(orderId, value)
      if (result.error) setError(result.error)
      else router.refresh()
    })
  }

  return (
    <section aria-labelledby="achats" className="card flex flex-col gap-3 p-4">
      <h2 id="achats" className="font-semibold">{t('Achats à faire · budget {budget}', { budget: formatDzd(budgetDzd) })}</h2>
      {list && <p className="text-sm">{list}</p>}
      <p className="text-sm text-zinc-500">
        {t('Payez les achats, photographiez le ticket et saisissez le montant. Le client vous rembourse à la livraison.')}
      </p>
      <label className="btn-ghost w-full">
        {photoDone ? <Check aria-hidden className="h-5 w-5" /> : <Camera aria-hidden className="h-5 w-5" />}
        {uploading ? t('Envoi de la photo…') : photoDone ? t('Ticket ajouté (reprendre)') : t('Photo du ticket de caisse')}
        <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => void upload(e.target.files?.[0])} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {t('Montant du ticket (DA)')}
        <input
          type="number"
          inputMode="numeric"
          min={1}
          max={budgetDzd}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="border bg-white px-4 py-3 text-base tabular-nums dark:bg-zinc-900"
        />
      </label>
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
          {t(error)}
        </p>
      )}
      <button type="button" onClick={submit} disabled={pending || uploading} className="btn-primary">
        {pending ? t('Enregistrement…') : t('Valider les achats')}
      </button>
    </section>
  )
}
