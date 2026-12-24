import { Phone } from 'lucide-react'
import { totalDue, type Due } from '@/lib/driver/cash'
import type { T } from '@/lib/i18n/core'
import { formatDzd } from '@/lib/money'

/** « Ma caisse » : espèces encaissées aujourd'hui et argent à remettre, boutique par boutique. */
export function DriverCash({ cashTodayDzd, dues, t }: { cashTodayDzd: number; dues: Due[]; t: T }) {
  return (
    <section className="card flex flex-col gap-3 p-4">
      <h2 className="text-lg font-bold">{t('Ma caisse')}</h2>
      <dl className="grid grid-cols-2 gap-3">
        <div>
          <dt className="text-sm text-zinc-500">{t('Encaissé aujourd’hui')}</dt>
          <dd className="text-2xl font-semibold tabular-nums">{formatDzd(cashTodayDzd, t)}</dd>
        </div>
        <div>
          <dt className="text-sm text-zinc-500">{t('À remettre aux boutiques')}</dt>
          <dd className="text-2xl font-semibold tabular-nums text-link">{formatDzd(totalDue(dues), t)}</dd>
        </div>
      </dl>
      {dues.length === 0 ? (
        <p className="text-sm text-zinc-500">{t('Vous ne devez rien aux boutiques.')}</p>
      ) : (
        <>
          <ul className="divide-y divide-black/5 dark:divide-white/10">
            {dues.map((d) => (
              <li key={d.shopId} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span>
                  <bdi className="block font-medium">{d.shopName ?? t('Boutique')}</bdi>
                  <span className="text-zinc-500">{t(d.orderIds.length > 1 ? '{n} commandes' : '{n} commande', { n: d.orderIds.length })}</span>
                </span>
                <span className="flex items-center gap-3">
                  <span className="font-semibold tabular-nums">{formatDzd(d.amountDzd, t)}</span>
                  {d.shopPhone && (
                    <a href={`tel:${d.shopPhone}`} aria-label={`${t('Appeler la boutique')} ${d.shopName ?? ''}`} className="grid h-11 w-11 place-items-center rounded-full bg-brand-soft text-link">
                      <Phone aria-hidden className="h-5 w-5" />
                    </a>
                  )}
                </span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-zinc-500">{t('La boutique confirme dans son espace quand elle a reçu l’argent.')}</p>
        </>
      )}
    </section>
  )
}
