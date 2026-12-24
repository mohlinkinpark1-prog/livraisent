import { ChevronRight, Coins } from 'lucide-react'
import Link from 'next/link'
import type { T } from '@/lib/i18n/core'
import { pointsState, type MyPoints } from '@/lib/points'

/** Résumé des points sur l'accueil : essai, solde, ou alerte quand il faut recharger. */
export function PointsCard({ points, role, now, t }: { points: MyPoints; role: 'boutique' | 'livreur'; now: Date; t: T }) {
  const s = pointsState(points, role, now)
  const alert = s.kind === 'empty' || s.kind === 'low' || (s.kind === 'trial' && s.ending)
  const title =
    s.kind === 'trial'
      ? t(s.daysLeft > 1 ? 'Essai gratuit : encore {n} jours' : 'Essai gratuit : dernier jour', { n: s.daysLeft })
      : t('{n} points', { n: s.available })
  const text =
    s.kind === 'trial'
      ? s.ending
        ? t('Rechargez vos points pour continuer après l’essai.')
        : t('Aucun point n’est retiré pendant l’essai.')
      : s.kind === 'empty'
        ? t('Vous n’avez plus assez de points : rechargez pour recevoir des commandes.')
        : s.kind === 'low'
          ? t('Bientôt vide : pensez à recharger.')
          : t('Voir l’historique ou recharger')
  return (
    <Link
      href={`/${role}/points`}
      className={`flex items-center gap-4 rounded-3xl p-4 transition ${
        alert ? 'bg-amber-100 text-amber-950 hover:bg-amber-200 dark:bg-amber-950 dark:text-amber-100' : 'card hover:shadow-lift'
      }`}
    >
      <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${alert ? 'bg-white/60 dark:bg-black/25' : 'bg-brand-soft text-link'}`}>
        <Coins aria-hidden className="h-5 w-5" />
      </span>
      <span className="flex-1">
        <span className="block font-semibold tabular-nums">{title}</span>
        <span className={`block text-sm ${alert ? '' : 'text-zinc-500'}`}>{text}</span>
      </span>
      <ChevronRight aria-hidden className="h-5 w-5 shrink-0 rtl:rotate-180" />
    </Link>
  )
}
