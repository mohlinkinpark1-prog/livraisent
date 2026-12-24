import { MessageCircle } from 'lucide-react'
import type { T } from '@/lib/i18n/core'
import { formatDzd } from '@/lib/money'
import type { Referral, Reward } from '@/lib/queries/referral'

/** Le code de parrainage à envoyer, et les réductions déjà gagnées. */
export function ReferralCard({ referral, rewards, t }: { referral: Referral; rewards: Reward[]; t: T }) {
  const amount = formatDzd(referral.discount_dzd, t)
  const message = t('Commande sur Wassalli avec mon code {code} : {amount} de réduction sur ta première livraison. {url}', {
    code: referral.code,
    amount,
    url: 'https://wassalli-dz.vercel.app',
  })
  return (
    <>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        {t('Votre ami gagne {amount} sur sa première livraison. Quand elle est livrée, vous gagnez {amount} aussi.', { amount })}
      </p>
      <p className="neu-inset rounded-2xl p-4 text-center text-2xl font-bold tracking-widest" dir="ltr">
        {referral.code}
      </p>
      <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener" className="btn-primary">
        <MessageCircle aria-hidden className="h-5 w-5" />
        {t('Envoyer mon code sur WhatsApp')}
      </a>
      <p className="text-sm">
        {t('Amis parrainés : {n}', { n: referral.friends })}
      </p>
      {rewards.length > 0 && (
        <p className="rounded-lg bg-brand-soft px-3 py-2 text-sm">
          {t('Réductions à utiliser : {n}. Elles vous sont proposées quand vous commandez.', { n: rewards.length })}
        </p>
      )}
    </>
  )
}
