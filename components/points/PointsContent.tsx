import { requireRole } from '@/lib/auth/require-role'
import { dateLocale, translator, type T } from '@/lib/i18n/core'
import { getLocale } from '@/lib/i18n/server'
import { formatDzd } from '@/lib/money'
import { pointsByDay, pointsForecast, pointsState } from '@/lib/points'
import { getMyLastRecharge, getMyPoints, getMyPointsEntries, getMyPointsUses, getPaymentInfo, getPointsPacks, type PointsEntry } from '@/lib/queries/points'
import { createServerSupabase } from '@/lib/supabase/server'
import { PointsGauge, PointsWeek } from './PointsCharts'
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
  const now = new Date()
  const [points, packs, paymentInfo, entries, last, uses] = await Promise.all([
    getMyPoints(supabase),
    getPointsPacks(supabase),
    getPaymentInfo(supabase),
    getMyPointsEntries(supabase, profile.id),
    getMyLastRecharge(supabase, profile.id),
    getMyPointsUses(supabase, profile.id, now),
  ])
  const locale = await getLocale()
  const t = translator(locale)
  if (!points) return <p className="text-zinc-600 dark:text-zinc-400">{t('Vos points arriveront quand votre compte sera validé.')}</p>
  const state = pointsState(points, role, now)
  const available = points.balance - points.reserved
  const forecast = pointsForecast(available, uses)
  const week = pointsByDay(uses, now)
  const date = (iso: string) => new Date(iso).toLocaleDateString(dateLocale(locale), { day: 'numeric', month: 'long', timeZone: 'Africa/Algiers' })

  return (
    <>
      <section className="card flex flex-col items-center gap-1 p-4 text-center">
        <PointsGauge
          value={state.kind === 'trial' ? state.daysLeft : available}
          max={state.kind === 'trial' ? 30 : Math.max(available, last?.status === 'approved' ? last.points : 0, 50)}
          label={
            state.kind === 'trial'
              ? t(state.daysLeft > 1 ? 'jours d’essai gratuit' : 'dernier jour d’essai')
              : t('Points disponibles')
          }
        />
        {state.kind === 'trial' && points.balance > 0 && <p className="font-semibold">{t('{n} points', { n: available })}</p>}
        {forecast && (
          <>
            <p className="font-semibold">
              {t(role === 'boutique' ? 'Encore environ {n} commandes' : 'Encore environ {n} courses', { n: forecast.orders })}
            </p>
            <p className="text-sm text-zinc-500">
              {forecast.days < 1
                ? t('À votre rythme, moins d’un jour')
                : forecast.days === 1
                  ? t('À votre rythme, assez pour 1 jour')
                  : forecast.days > 60
                    ? t('À votre rythme, assez pour plus de 2 mois')
                    : t('À votre rythme, assez pour {n} jours', { n: forecast.days })}
            </p>
          </>
        )}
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

      {week.some((d) => d.points > 0) && <PointsWeek days={week} trial={state.kind === 'trial'} t={t} locale={locale} />}

      <section className="card flex flex-col gap-2 p-4 text-sm">
        <h2 className="text-lg font-bold">{t('Comment ça marche')}</h2>
        <ul className="list-disc ps-5">
          <li>{role === 'boutique' ? t('1 point par tranche de 100 DA de produits, sans la livraison.') : t('1 point par tranche de 100 DA de livraison, sans les produits.')}</li>
          <li>{role === 'boutique' ? t('Exemple : 1 450 DA de produits = 14 points.') : t('Exemple : 250 DA de livraison = 2 points.')}</li>
          <li>{t('Les points sont retirés seulement quand la commande est livrée.')}</li>
          <li>{t('1 point vaut 10 DA. Les points n’expirent pas.')}</li>
        </ul>
      </section>

      <RechargeForm packs={packs} paymentInfo={paymentInfo} last={last} />

      <section className="card flex flex-col gap-2 p-4">
        <h2 className="text-lg font-bold">{t('Historique des points')}</h2>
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
