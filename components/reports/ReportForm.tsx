'use client'

import { Flag } from 'lucide-react'
import { useState, useTransition } from 'react'
import { createReport } from '@/app/actions/reports'
import { useT } from '@/components/i18n/LocaleProvider'
import { REPORT_CATEGORIES, REPORT_LABELS, type ReportCategory } from '@/lib/reports/categories'

const field = 'rounded-xl border bg-white px-3 py-2.5 text-base dark:bg-zinc-900'

/** « Signaler un problème » : envoyé à l'équipe Wassalli (page admin). */
export function ReportForm({ orderId = null }: { orderId?: string | null }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const [category, setCategory] = useState<ReportCategory | ''>('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [pending, startTransition] = useTransition()

  if (sent) {
    return (
      <p role="status" className="rounded-lg bg-brand-soft px-3 py-2 text-sm">
        {t('Merci, votre signalement a été transmis à l’équipe Wassalli.')}
      </p>
    )
  }
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="flex items-center gap-1.5 self-start text-sm text-zinc-500 underline hover:text-zinc-800 dark:hover:text-zinc-200">
        <Flag aria-hidden className="h-4 w-4" />
        {t('Signaler un problème')}
      </button>
    )
  }

  return (
    <form
      className="card flex flex-col gap-3 p-4"
      onSubmit={(e) => {
        e.preventDefault()
        setError(null)
        startTransition(async () => {
          const res = await createReport({ category, message, orderId })
          if (res.error) setError(res.error)
          else setSent(true)
        })
      }}
    >
      <h2 className="font-medium">{t('Signaler un problème')}</h2>
      <label className="flex flex-col gap-1 text-sm">
        {t('Type de problème')}
        <select value={category} onChange={(e) => setCategory(e.target.value as ReportCategory)} className={field} required>
          <option value="" disabled>
            {t('Choisir…')}
          </option>
          {REPORT_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {t(REPORT_LABELS[c])}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {t('Que s’est-il passé ?')}
        <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={3} maxLength={1000} className={field} required />
      </label>
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className="btn-primary min-h-11 px-4 text-sm">
          {pending ? t('Envoi…') : t('Envoyer le signalement')}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="px-2 text-sm underline">
          {t('Annuler')}
        </button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {t(error)}
        </p>
      )}
    </form>
  )
}
