'use client'

import { Check, HandCoins, Route } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { acceptCourse, counterOffer } from '@/app/actions/driver'
import { UnconfirmedBadge } from '@/components/orders/ConfirmClient'
import { PersonCard } from '@/components/profile/PersonCard'
import { errorBox, inputClass, primaryButton } from '@/components/shop/boutique-ui'
import { formatKm } from '@/lib/geo/distance'
import { formatDzd } from '@/lib/money'
import { pointsCost, promoPoints } from '@/lib/points'
import type { CounterOffer } from '@/lib/queries/counter-offers'
import type { CourseOffer } from '@/lib/queries/courses'
import type { UserCard } from '@/lib/queries/user-cards'
import { useLocale, useT } from '@/components/i18n/LocaleProvider'
import { formatSchedule } from '@/lib/errand/schedule'
import { dateLocale } from '@/lib/i18n/core'

/** Une course prête : gain, trajet, argent à encaisser, bouton Accepter. */
export function CourseOfferCard({
  offer,
  disabled,
  myCounter = null,
  customer,
  freeTrial = false,
  extraKm,
}: {
  offer: CourseOffer
  disabled?: boolean
  myCounter?: CounterOffer | null
  /** Fiche du client : prénom, note, commandes reçues. */
  customer?: UserCard
  /** Essai gratuit : le coût en points est montré mais pas retiré. */
  freeTrial?: boolean
  /** Déjà en course : km ajoutés par celle-ci, qui est sur le même trajet. */
  extraKm?: number
}) {
  const t = useT()
  const locale = useLocale()
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const [counterOpen, setCounterOpen] = useState(false)
  const [counterFee, setCounterFee] = useState('')
  const waiting = myCounter?.status === 'pending'

  function sendCounter() {
    const fee = Number(counterFee)
    if (!Number.isInteger(fee) || fee <= 0) {
      setError(t('Indiquez un prix en dinars'))
      return
    }
    setError(null)
    startTransition(async () => {
      const result = await counterOffer(offer.id, fee)
      if (result.ok) {
        setCounterOpen(false)
        setCounterFee('')
        router.refresh()
      } else setError(result.error)
    })
  }

  return (
    <article className="flex flex-col gap-3 card p-4">
      <header className="flex items-baseline justify-between gap-2">
        <div>
          <p className="text-4xl leading-none font-extrabold tabular-nums">{formatDzd(offer.delivery_fee_dzd, t)}</p>
          <p className="mt-1 text-sm text-zinc-500">{t('prix proposé par le client')}</p>
        </div>
        <p className="text-base font-semibold">
          {offer.tripKm !== null ? `${t('trajet')} ${formatKm(offer.tripKm, t)}` : ''}
        </p>
      </header>

      {extraKm !== undefined && (
        <p className="flex items-center gap-2 rounded-xl bg-brand px-3 py-2 text-sm font-semibold text-brand-fg">
          <Route aria-hidden className="h-5 w-5 shrink-0" />
          {extraKm < 0.1 ? t('Sur votre trajet, sans détour') : t('Sur votre trajet : {km} de plus', { km: formatKm(extraKm, t) })}
        </p>
      )}

      <PersonCard card={customer} fallback={t('Client')} compact />
      {offer.needs_confirmation && <UnconfirmedBadge />}

      <ol className="flex flex-col gap-4 text-[0.9375rem]">
        {/* départ puis arrivée, reliés par le trajet pointillé */}
        <li className="relative ps-7 before:absolute before:start-1 before:top-1.5 before:h-3.5 before:w-3.5 before:rounded-full before:border-[3px] before:border-link after:absolute after:start-[0.625rem] after:top-7 after:-bottom-4 after:border-s-2 after:border-dotted after:border-field-line">
          <span className="font-semibold">
            {offer.kind === 'errand' ? t('Retrait : point de départ') : `${t('Retrait :')} ${offer.pickup?.name ?? t('Boutique')}`}
          </span>
          {offer.toShopKm !== null && <span className="text-zinc-500"> · {t('à {km} de vous', { km: formatKm(offer.toShopKm, t) })}</span>}
          <br />
          <span className="text-zinc-600 dark:text-zinc-400"><bdi>{t(offer.pickup?.address ?? '')}</bdi></span>
          {offer.kind === 'errand' && offer.item_description && (
            <>
              <br />
              <span>{offer.purchase_budget_dzd ? t('Achats') : t('Colis')} : {offer.item_description}</span>
              {offer.purchase_budget_dzd ? (
                <>
                  <br />
                  <span className="font-medium text-accent-ink">
                    {t('Achats à avancer : jusqu’à {amount}, remboursés à la livraison (photo du ticket demandée)', { amount: formatDzd(offer.purchase_budget_dzd, t) })}
                  </span>
                </>
              ) : null}
            </>
          )}
        </li>
        <li className="relative ps-7 before:absolute before:start-1 before:top-1.5 before:h-3.5 before:w-3.5 before:rounded-full before:bg-accent">
          <span className="font-semibold">{t('Livraison')}</span>
          <br />
          <span className="text-zinc-600 dark:text-zinc-400"><bdi>{t(offer.delivery_address)}</bdi></span>
        </li>
      </ol>

      {offer.scheduled_for && (
        <p className="rounded-xl bg-amber-100 px-3 py-2 text-sm font-medium text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          {t('Course programmée pour {when}', { when: formatSchedule(offer.scheduled_for, dateLocale(locale)) })}
        </p>
      )}
      <p className="rounded-xl bg-brand-soft px-3 py-2 text-sm">
        {offer.kind === 'errand'
          ? t('Livraison libre : encaisser {total}, tout est pour vous', { total: formatDzd(offer.total_dzd, t) })
          : t('Encaisser {total} auprès du client · remettre {shop} à la boutique', { total: formatDzd(offer.total_dzd, t), shop: formatDzd(offer.shop_amount_dzd, t) })}
      </p>

      {offer.delivery_discount_dzd > 0 && (
        <p className="text-sm font-medium">
          {t('Code promo : {cash} en espèces + {n} points pour votre livraison', {
            cash: formatDzd(offer.delivery_fee_dzd - offer.delivery_discount_dzd, t),
            n: promoPoints(offer.delivery_discount_dzd),
          })}
        </p>
      )}

      <p className="text-sm text-zinc-500">
        {t(freeTrial ? 'Coût : {n} points, gratuit pendant l’essai' : 'Coût : {n} points à la livraison', { n: pointsCost(offer.delivery_fee_dzd) })}
      </p>

      {waiting && (
        <p role="status" className="rounded-xl bg-amber-100 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          {t('Vous proposez {fee} : en attente de la réponse du client.', { fee: formatDzd(myCounter!.fee_dzd, t) })}
        </p>
      )}
      {myCounter?.status === 'declined' && (
        <p className="text-sm text-zinc-500">{t('Le client a refusé votre prix de {fee}.', { fee: formatDzd(myCounter.fee_dzd, t) })}</p>
      )}

      {error && (
        <p role="alert" className={errorBox}>
          {t(error)}
        </p>
      )}
      <button
        type="button"
        disabled={pending || disabled}
        onClick={() => {
          setError(null)
          startTransition(async () => {
            const result = await acceptCourse(offer.id)
            if (result.ok) router.push(`/livreur/course/${offer.id}`)
            else {
              setError(result.error)
              router.refresh()
            }
          })
        }}
        className={`${primaryButton} min-h-14 text-lg`}
      >
        <Check aria-hidden className="h-5 w-5" />
        {pending ? t('Envoi…') : t('Accepter à {fee}', { fee: formatDzd(offer.delivery_fee_dzd, t) })}
      </button>

      {counterOpen ? (
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-1 flex-col gap-1 text-sm">
            {t('Votre prix (DA)')}
            <input
              type="number"
              inputMode="numeric"
              min={1}
              step={10}
              value={counterFee}
              onChange={(e) => setCounterFee(e.target.value)}
              className={inputClass}
              autoFocus
            />
          </label>
          <button type="button" disabled={pending || disabled} onClick={sendCounter} className="btn-ghost min-h-12">
            {t('Envoyer')}
          </button>
          <button type="button" onClick={() => setCounterOpen(false)} className="text-action px-3">
            {t('Annuler')}
          </button>
        </div>
      ) : (
        <button
          type="button"
          disabled={pending || disabled}
          onClick={() => setCounterOpen(true)}
          className="btn-ghost min-h-12"
        >
          <HandCoins aria-hidden className="h-5 w-5" />
          {waiting ? t('Changer mon prix') : t('Proposer un autre prix')}
        </button>
      )}
    </article>
  )
}
