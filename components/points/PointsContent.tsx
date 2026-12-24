import { requireRole } from '@/lib/auth/require-role'
import { dateLocale, translator, type T } from '@/lib/i18n/core'
import { getLocale } from '@/lib/i18n/server'
import { formatDzd } from '@/lib/money'
import { pointsState } from '@/lib/points'
import { getMyLastRecharge, getMyPoints, getMyPointsEntries, getPaymentInfo, getPointsPacks, type PointsEntry } from '@/lib/queries/points'
import { createServerSupabase } from '@/lib/supabase/server'
import { RechargeForm } from './RechargeForm'

function entryLabel(e: PointsEntry, t: T): string {
  if (e.kind === 'recharge') return e.amount_dzd ? t('Recharge de {amount}', { amount: formatDzd(e.amount_dzd, t) }) : t('Recharge')
  if (e.kind === 'adjustment') return t('Correction de l’équipe Wassalli')
  if (e.kind === 'promo') return t('Code promo du client')
  return e.order_id ? t('Commande {id}', { id: e.order_id.slice(0, 8) }) : t('Commande')
}

/** Page « Mes points », commune aux boutiques et aux livreurs. */
export async function PointsContent({ role }: { role: 'boutique' | 'livreur' }) {
  const profile = await requireRole(role, `/${role}/points`)
  const supabase = await createServerSupabase() // appelle io() : l'heure ci-dessous est lue à la requête
  const [points, packs, paymentInfo, entries, last] = await Promise.all([
    getMyPoints(supabase),
    getPointsPacks(supabase),
    getPaymentInfo(supabase),
    getMyPointsEntries(supabase, profile.id),
    getMyLastRecharge(supabase, profile.id),
  ])
  const locale = await getLocale()
  const t = translator(locale)
  if (!points) return <p className="text-zinc-600 dark:text-zinc-400">{t('Vos points arriveront quand votre compte sera validé.')}</p>
  const state = pointsState(points, role, new Date())
  const date = (iso: string) => new Date(iso).toLocaleDateString(dateLocale(locale), { day: 'numeric', month: 'long', timeZone: 'Africa/Algiers' })

  return (
    <>
      <section className="card flex flex-col gap-1 p-4">
        <p className="text-sm text-zinc-500">{t('Points disponibles')}</p>
        <p className="text-4xl font-bold tabular-nums"><bdi>{points.balance - points.reserved}</bdi></p>
        {points.reserved > 0 && (
          <p className="text-sm text-zinc-500">{t('{n} points mis de côté pour vos commandes en cours', { n: points.reserved })}</p>
        )}
        {state.kind === 'trial' && (
          <p className="text-sm font-medium text-link">{t('Essai gratuit jusqu’au {date} : aucun point n’est retiré.', { date: date(points.trialEndsAt) })}</p>
        )}
        {state.kind === 'empty' && (
          <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-300">
            {role === 'boutique'
              ? t('Votre boutique est fermée tant que vous n’avez pas rechargé. Ensuite, rouvrez-la depuis l’accueil.')
              : t('Rechargez pour prendre de nouvelles courses.')}
          </p>
        )}
      </section>

      <section className="card flex flex-col gap-2 p-4 text-sm">
        <h2 className="text-base font-medium">{t('Comment ça marche')}</h2>
        <ul className="list-disc ps-5">
          <li>{role === 'boutique' ? t('1 point par tranche de 100 DA de produits, sans la livraison.') : t('1 point par tranche de 100 DA de livraison, sans les produits.')}</li>
          <li>{role === 'boutique' ? t('Exemple : 1 450 DA de produits = 14 points.') : t('Exemple : 250 DA de livraison = 2 points.')}</li>
          <li>{t('Les points sont retirés seulement quand la commande est livrée.')}</li>
          <li>{t('1 point vaut 10 DA. Les points n’expirent pas.')}</li>
        </ul>
      </section>

      <RechargeForm packs={packs} paymentInfo={paymentInfo} last={last} />

      <section className="card flex flex-col gap-2 p-4">
        <h2 className="font-medium">{t('Historique des points')}</h2>
        {entries.length === 0 ? (
          <p className="text-sm text-zinc-500">{t('Aucun mouvement pour le moment.')}</p>
        ) : (
          <ul className="divide-y divide-black/5 dark:divide-white/10">
            {entries.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span>
                  {entryLabel(e, t)}
                  <span className="block text-xs text-zinc-500">
                    {date(e.created_at)}
                    {e.kind === 'adjustment' && e.note && <> · <bdi>{e.note}</bdi></>}
                    {e.kind === 'order' && e.points === 0 && e.cost !== null && <> · {t('gratuit pendant l’essai, sinon {n} points', { n: e.cost })}</>}
                  </span>
                </span>
                <bdi className={`font-semibold tabular-nums ${e.points > 0 ? 'text-link' : ''}`}>{e.points > 0 ? `+${e.points}` : e.points}</bdi>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}
