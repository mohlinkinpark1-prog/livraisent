import { Star } from 'lucide-react'
import type { Metadata } from 'next'
import { Suspense } from 'react'
import { BackLink } from '@/components/layout/BackLink'
import { Stars } from '@/components/ratings/Stars'
import { requireRole } from '@/lib/auth/require-role'
import { dateLocale, translator } from '@/lib/i18n/core'
import { getLocale, getT } from '@/lib/i18n/server'
import { getMyReviews, summarize } from '@/lib/queries/reviews'
import { createServerSupabase } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Mes avis · Wassalli' }

async function ReviewsContent() {
  await requireRole('livreur', '/livreur/avis')
  const supabase = await createServerSupabase()
  const reviews = await getMyReviews(supabase)
  const locale = await getLocale()
  const t = translator(locale)
  if (reviews.length === 0) return <p className="text-zinc-600 dark:text-zinc-400">{t('Pas encore d’avis.')}</p>

  const { average, counts } = summarize(reviews)
  const comments = reviews.filter((r) => r.comment)
  const month = (iso: string) => new Date(iso).toLocaleDateString(dateLocale(locale), { month: 'long', year: 'numeric', timeZone: 'UTC' })
  return (
    <>
      <section className="card flex items-center gap-6 p-4" aria-label={t('Note moyenne')}>
        <div className="flex flex-col items-center gap-1">
          <span className="text-4xl font-bold tabular-nums">{average!.toLocaleString('fr-FR', { minimumFractionDigits: 1 })}</span>
          <Stars value={average!} label={t('{n} sur 5', { n: average! })} />
          <span className="text-sm text-zinc-500">{t('{n} avis', { n: reviews.length })}</span>
        </div>
        <ul className="flex flex-1 flex-col gap-1">
          {counts.map(({ stars, count }) => (
            <li key={stars} className="grid grid-cols-[2rem_1fr_1.5rem] items-center gap-2 text-sm">
              <span className="inline-flex items-center gap-1 tabular-nums">
                {stars}
                <Star aria-hidden className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
              </span>
              <span aria-hidden className="h-2 overflow-hidden rounded-full bg-black/[0.07] dark:bg-white/[0.1]">
                <span className="block h-full rounded-full bg-amber-500" style={{ width: `${(count / reviews.length) * 100}%` }} />
              </span>
              <span className="text-end text-zinc-500 tabular-nums">{count}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">{t('Commentaires')}</h2>
        {comments.length === 0 ? (
          <p className="text-sm text-zinc-500">{t('Aucun commentaire pour le moment.')}</p>
        ) : (
          <ul className="card divide-y divide-zinc-200 dark:divide-zinc-800">
            {comments.map((r, i) => (
              <li key={i} className="flex flex-col gap-1 p-4">
                <span className="flex items-center justify-between gap-2">
                  <Stars value={r.stars} label={t('{n} sur 5', { n: r.stars })} />
                  <span className="text-xs text-zinc-500">{month(r.month)}</span>
                </span>
                <p className="break-words"><bdi>{r.comment}</bdi></p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}

export default async function ReviewsPage() {
  const t = await getT()
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6">
      <BackLink href="/livreur" label={t('Mon espace')} />
      <header>
        <h1 className="text-3xl font-bold">{t('Mes avis')}</h1>
        <p className="text-sm text-zinc-500">{t('Les avis des clients sont anonymes.')}</p>
      </header>
      <Suspense fallback={<p className="text-zinc-500">{t('Chargement…')}</p>}>
        <ReviewsContent />
      </Suspense>
    </main>
  )
}
