'use client'

import { Heart } from 'lucide-react'
import { useState, useTransition } from 'react'
import { setFavorite } from '@/app/actions/favorites'
import { useT } from '@/components/i18n/LocaleProvider'

/** Cœur d'une boutique : répond tout de suite, revient en arrière si l'envoi échoue. */
export function FavoriteButton({ shopId, initial }: { shopId: string; initial: boolean }) {
  const t = useT()
  const [favorite, setFavoriteState] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  function toggle() {
    const next = !favorite
    setFavoriteState(next)
    setError(null)
    startTransition(async () => {
      const result = await setFavorite(shopId, next).catch(() => ({ error: 'Action impossible pour le moment, réessayez' }))
      if (!result.error) return
      setFavoriteState(!next)
      setError(result.error)
    })
  }

  return (
    <>
      <button type="button" onClick={toggle} disabled={pending} aria-pressed={favorite} className="btn-ghost">
        <Heart aria-hidden className={`h-5 w-5 ${favorite ? 'fill-current text-accent-ink' : ''}`} />
        {t(favorite ? 'Dans vos favoris' : 'Ajouter aux favoris')}
      </button>
      {error && (
        <p role="alert" className="text-sm rounded-xl bg-red-50 px-3 py-2 text-red-800">
          {t(error)}
        </p>
      )}
    </>
  )
}
