'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { rateOrder } from '@/app/actions/ratings'
import { errorBox, inputClass, primaryButton } from '@/components/shop/boutique-ui'
import type { MyRating } from '@/lib/queries/user-cards'

const LABELS = ['Très mauvais', 'Mauvais', 'Correct', 'Bien', 'Excellent']

type Props = {
  orderId: string
  /** Qui est noté, ex. « le livreur » ou « le client ». */
  who: string
  existing: MyRating | null
}

/** Noter l'autre personne après la livraison : 1 à 5 étoiles et un commentaire facultatif. */
export function RateOrderForm({ orderId, who, existing }: Props) {
  const router = useRouter()
  const [stars, setStars] = useState(0)
  const [comment, setComment] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<MyRating | null>(existing)
  const [pending, startTransition] = useTransition()

  if (done) {
    return (
      <section className="card flex flex-col gap-1 p-4 text-sm" aria-label="Votre note">
        <p>
          Vous avez noté {who} : <strong aria-label={`${done.stars} sur 5`}>{'★'.repeat(done.stars)}{'☆'.repeat(5 - done.stars)}</strong>
        </p>
        {done.comment && <p className="text-zinc-600 dark:text-zinc-400">« {done.comment} »</p>}
        <p className="text-zinc-500">Merci, votre avis aide les autres utilisateurs.</p>
      </section>
    )
  }

  return (
    <form
      className="card flex flex-col gap-3 p-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (stars === 0) {
          setError('Choisissez une note de 1 à 5 étoiles')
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
      <h2 className="font-medium">Notez {who}</h2>
      <div role="radiogroup" aria-label="Note sur 5" className="flex gap-1">
        {LABELS.map((label, i) => {
          const value = i + 1
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={stars === value}
              aria-label={`${value} étoile${value > 1 ? 's' : ''} : ${label}`}
              onClick={() => setStars(value)}
              className={`min-h-11 min-w-11 text-3xl leading-none ${value <= stars ? 'text-amber-500' : 'text-zinc-300 dark:text-zinc-600'}`}
            >
              ★
            </button>
          )
        })}
      </div>
      {stars > 0 && <p className="text-sm text-zinc-600 dark:text-zinc-400">{LABELS[stars - 1]}</p>}
      <label className="flex flex-col gap-1 text-sm">
        Commentaire (facultatif)
        <textarea value={comment} onChange={(e) => setComment(e.target.value.slice(0, 300))} rows={2} maxLength={300} className={inputClass} />
      </label>
      {error && (
        <p role="alert" className={errorBox}>
          {error}
        </p>
      )}
      <button type="submit" disabled={pending} className={`${primaryButton} min-h-12`}>
        {pending ? 'Envoi…' : 'Envoyer ma note'}
      </button>
      <p className="text-xs text-zinc-500">Vous avez 7 jours après la livraison pour noter.</p>
    </form>
  )
}
