'use client'

import { Star } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { rateOrder } from '@/app/actions/ratings'
import { Stars } from '@/components/ratings/Stars'
import { errorBox, inputClass, primaryButton } from '@/components/shop/boutique-ui'
import type { MyRating } from '@/lib/queries/user-cards'
import { useT } from '@/components/i18n/LocaleProvider'

const LABELS = ['Très mauvais', 'Mauvais', 'Correct', 'Bien', 'Excellent']

type Props = {
  orderId: string
  /** Qui est noté, ex. « le livreur » ou « le client ». */
  who: string
  existing: MyRating | null
}

/** Noter l'autre personne après la livraison : 1 à 5 étoiles et un commentaire facultatif. */
export function RateOrderForm({ orderId, who, existing }: Props) {
  const t = useT()
  const router = useRouter()
  const [stars, setStars] = useState(0)
  const [comment, setComment] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<MyRating | null>(existing)
  const [pending, startTransition] = useTransition()

  if (done) {
    return (
      <section className="card flex flex-col gap-1 p-4 text-sm" aria-label={t('Votre note')}>
        <p className="flex flex-wrap items-center gap-2">
          {t('Vous avez noté {who} :', { who })} <Stars value={done.stars} label={t('{n} sur 5', { n: done.stars })} />
        </p>
        {done.comment && <p className="text-zinc-600 dark:text-zinc-400">« {done.comment} »</p>}
        <p className="text-zinc-500">{t('Merci pour votre avis.')}</p>
      </section>
    )
  }

  return (
    <form
      className="card flex flex-col gap-3 p-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (stars === 0) {
          setError(t('Choisissez une note de 1 à 5 étoiles'))
          return
        }
        setError(null)
        startTransition(async () => {
          const result = await rateOrder(orderId, stars, comment)
          if (result.ok) {
            setDone({ stars, comment: comment.trim() || null })
            router.refresh()
          } else setError(result.error)
        })
      }}
    >
      <h2 className="text-lg font-bold">{t('Notez {who}', { who })}</h2>
      <div role="radiogroup" aria-label={t('Note sur 5')} className="flex gap-1">
        {LABELS.map((label, i) => {
          const value = i + 1
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={stars === value}
              aria-label={`${t(value > 1 ? '{n} étoiles' : '{n} étoile', { n: value })} : ${t(label)}`}
              onClick={() => setStars(value)}
              className="grid min-h-11 min-w-11 place-items-center"
            >
              <Star aria-hidden className={`h-8 w-8 ${value <= stars ? 'fill-amber-500 text-amber-500' : 'text-zinc-400 dark:text-zinc-600'}`} />
            </button>
          )
        })}
      </div>
      {stars > 0 && <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(LABELS[stars - 1])}</p>}
      <label className="flex flex-col gap-1 text-sm">
        {t('Commentaire (facultatif)')}
        <textarea value={comment} onChange={(e) => setComment(e.target.value.slice(0, 300))} rows={2} maxLength={300} className={inputClass} />
      </label>
      {error && (
        <p role="alert" className={errorBox}>
          {t(error)}
        </p>
      )}
      <button type="submit" disabled={pending} className={`${primaryButton} min-h-12`}>
        {pending ? t('Envoi…') : t('Envoyer ma note')}
      </button>
      <p className="text-xs text-zinc-500">{t('Vous avez 7 jours après la livraison pour noter.')}</p>
    </form>
  )
}
