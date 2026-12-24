import { Send } from 'lucide-react'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { headers } from 'next/headers'
import { Suspense } from 'react'
import { BackLink } from '@/components/layout/BackLink'
import { OrderStatusBadge } from '@/components/orders/OrderStatusBadge'
import { EnableNotifications } from '@/components/notifications/EnableNotifications'
import { CancelOrderButton } from '@/components/orders/CancelOrderButton'
import { OrderChat } from '@/components/chat/OrderChat'
import { ConfirmByWhatsApp, TrackByWhatsApp } from '@/components/orders/ConfirmClient'
import { CounterOffers } from '@/components/orders/CounterOffers'
import { MissingQuestion } from '@/components/orders/MissingQuestion'
import { OrderPlaceForm } from '@/components/orders/OrderPlaceForm'
import { RecipientLink } from '@/components/orders/RecipientLink'
import { RepeatOrder } from '@/components/orders/RepeatOrder'
import { ReorderButton } from '@/components/orders/ReorderButton'
import { LiveOrderTracking } from '@/components/orders/LiveOrderTracking'
import { PersonCard } from '@/components/profile/PersonCard'
import { RateOrderForm } from '@/components/ratings/RateOrderForm'
import { ReportForm } from '@/components/reports/ReportForm'
import { RECEIPTS_BUCKET } from '@/lib/errand/purchase'
import { formatSchedule, isUpcoming } from '@/lib/errand/schedule'
import { getOrderPlace } from '@/lib/orders/attach-place'
import { DELIVERY_PHOTOS_BUCKET, PHOTO_URL_SECONDS } from '@/lib/photos'
import { getTrackingToken } from '@/lib/queries/tracking'
import { isTerminal } from '@/lib/orders/state-machine'
import { formatDzd } from '@/lib/money'
import { getPendingCounterOffers } from '@/lib/queries/counter-offers'
import { dateLocale } from '@/lib/i18n/core'
import { getLocale, getT } from '@/lib/i18n/server'
import { chatOpen, getOrderMessages } from '@/lib/queries/messages'
import { getDriverPhone, getOrderDetail } from '@/lib/queries/orders'
import { getMyRating, getUserCards } from '@/lib/queries/user-cards'
import { createServerSupabase } from '@/lib/supabase/server'

type Props = { params: Promise<{ orderId: string }> }

async function OrderContent({ params }: Props) {
  const { orderId } = await params
  const supabase = await createServerSupabase()
  const { data } = await supabase.auth.getClaims()
  const userId = data?.claims?.sub
  if (!userId) redirect(`/login?next=${encodeURIComponent(`/orders/${orderId}`)}`)

  const detail = await getOrderDetail(supabase, orderId, userId)
  const locale = await getLocale()
  const t = await getT()
  if (!detail) notFound()
  const { order, items, shopName, shop, deliveryCode, tracking } = detail
  // Prix négociable tant qu'aucun livreur n'a pris la course
  const negotiable = order.customer_id === userId && order.driver_id === null && ['pending', 'accepted', 'ready'].includes(order.status)
  const counterOffers = negotiable ? await getPendingCounterOffers(supabase, order.id) : []
  const errand = order.kind === 'errand'
  const delivered = order.status === 'delivered'
  const finished = isTerminal(order.status)
  const isCustomer = order.customer_id === userId
  const toConfirm = isCustomer && !!order.needs_confirmation && !finished && order.status !== 'picked_up'
  const [cards, myRating, me] = await Promise.all([
    getUserCards(supabase, [order.driver_id, ...counterOffers.map((o) => o.driver_id)]),
    delivered && isCustomer && order.driver_id ? getMyRating(supabase, order.id, userId) : Promise.resolve(null),
    isCustomer && !finished ? supabase.from('profiles').select('phone').eq('id', userId).maybeSingle<{ phone: string | null }>() : Promise.resolve(null),
  ])
  // Photo du ticket de caisse (lien temporaire, espace privé)
  const receiptUrl = order.receipt_path
    ? (await supabase.storage.from(RECEIPTS_BUCKET).createSignedUrl(order.receipt_path, 600)).data?.signedUrl ?? null
    : null
  // Photo de la remise : le client, le livreur et l'admin seulement (la boutique n'obtient pas de lien)
  const deliveryPhotoUrl = order.delivery_photo_path
    ? (await supabase.storage.from(DELIVERY_PHOTOS_BUCKET).createSignedUrl(order.delivery_photo_path, PHOTO_URL_SECONDS)).data?.signedUrl ?? null
    : null
  const [place, trackingToken] = await Promise.all([
    isCustomer && !finished ? getOrderPlace(supabase, order.id) : Promise.resolve(null),
    isCustomer && errand && !finished ? getTrackingToken(supabase, order.id) : Promise.resolve(null),
  ])
  const h = await headers()
  const origin = `${h.get('x-forwarded-proto')?.split(',')[0] ?? 'https'}://${h.get('x-forwarded-host') ?? h.get('host')}`
  const chat = isCustomer && chatOpen(order) ? await getOrderMessages(supabase, order.id) : null
  // Pendant la course, sa fiche est dans le panneau de la carte
  const showDriver = order.driver_id !== null && delivered

  // Livreur en route : la carte passe en tête de page
  const live = order.status === 'assigned' || order.status === 'picked_up'
  const driverPhone = live && isCustomer ? await getDriverPhone(supabase, order.id) : null
  const tracker = (
    <LiveOrderTracking
      initialOrder={{ id: order.id, status: order.status, driver_id: order.driver_id, cancel_reason: order.cancel_reason }}
      shop={shop}
      destination={{ lat: order.delivery_lat, lng: order.delivery_lng }}
      initialPosition={tracking}
      kind={order.kind}
      driver={order.driver_id ? cards[order.driver_id] : undefined}
      driverPhone={driverPhone}
      chatHref={chat ? '#chat' : undefined}
    />
  )

  return (
    <>
      {live && tracker}
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-3xl leading-tight font-bold text-balance">{errand ? t('Livraison libre') : shopName ? <WithName text={t('Commande chez {shop}', { shop: '\u0000' })} name={shopName} /> : t('Commande')}</h1>
          <p className="text-sm text-zinc-500">
            {t('Passée le')}{' '}
            {new Date(order.created_at).toLocaleString(dateLocale(locale), {
              dateStyle: 'medium',
              timeStyle: 'short',
              timeZone: 'Africa/Algiers',
            })}
          </p>
        </div>
        <OrderStatusBadge status={order.status} kind={order.kind} />
      </header>

      {isCustomer && order.missing_asked_at && order.status === 'accepted' && (
        <MissingQuestion
          orderId={order.id}
          names={items.filter((i) => i.missing).map((i) => i.product_name)}
          newTotalDzd={order.total_dzd - items.reduce((sum, i) => sum + (i.missing ? i.line_total_dzd : 0), 0)}
        />
      )}

      {toConfirm && <ConfirmByWhatsApp orderId={order.id} phone={me?.data?.phone ?? null} />}

      {deliveryCode && (
        <section className="panel p-5 text-center">
          <h2 className="font-semibold text-brand-muted">{t('Code de livraison')}</h2>
          <p className="my-2 ps-[0.3em] font-mono text-6xl font-bold tracking-[0.3em]" dir="ltr" aria-label={`${t('Code')} ${deliveryCode.split('').join(' ')}`}>
            {deliveryCode}
          </p>
          <p className="text-sm text-white">
            {errand
              ? t('Donnez ce code à la personne qui reçoit le colis : elle le dira au livreur à la remise.')
              : t('Donnez ce code au livreur seulement quand vous avez reçu votre commande.')}
          </p>
        </section>
      )}

      {order.scheduled_for && order.status === 'ready' && !order.driver_id && (
        <section className="card flex flex-col gap-1 p-4">
          <h2 className="text-lg font-bold">{t('Course programmée pour {when}', { when: formatSchedule(order.scheduled_for, dateLocale(locale)) })}</h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {isUpcoming(order, new Date())
              ? t('Les livreurs la verront 30 minutes avant.')
              : t('Elle est maintenant proposée aux livreurs.')}
          </p>
        </section>
      )}
      {isCustomer && order.status === 'pending' && (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('Sans réponse de la boutique en 30 minutes, la commande est annulée.')}</p>
      )}
      {!finished && (
        <EnableNotifications
          reason={errand ? t('Soyez prévenu quand un livreur prend la course et quand le colis est livré.') : t('Soyez prévenu quand la boutique accepte et quand le livreur arrive.')}
        />
      )}
      {negotiable && (
        <CounterOffers
          orderId={order.id}
          subtotalDzd={order.subtotal_dzd}
          proposedFeeDzd={order.delivery_fee_dzd}
          discountDzd={order.delivery_discount_dzd}
          initialOffers={counterOffers}
          initialCards={cards}
        />
      )}
      {!live && tracker}
      {order.shared_course && (
        <p className="rounded-xl bg-brand-soft px-3 py-2 text-sm">
          {t('Le livreur fait aussi une autre livraison sur son trajet : il peut arriver un peu plus tard.')}
        </p>
      )}
      {trackingToken && order.recipient_phone && (
        <RecipientLink orderId={order.id} url={`${origin}/suivi/${trackingToken}`} phone={order.recipient_phone} code={deliveryCode} />
      )}
      {isCustomer && !finished && (
        <OrderPlaceForm key={`${place?.landmark}${place?.photoPath}`} orderId={order.id} initial={place && { landmark: place.landmark, photoPath: place.photoPath }} />
      )}
      {deliveryPhotoUrl && (
        <section aria-labelledby="photo-livraison" className="card flex flex-col gap-2 p-4">
          <h2 id="photo-livraison" className="text-lg font-bold">{t('Photo de la livraison')}</h2>
          <a href={deliveryPhotoUrl} target="_blank" rel="noopener noreferrer" title={t('Ouvrir en grand')}>
            {/* eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire, pas d'optimisation */}
            <img src={deliveryPhotoUrl} alt={t('Photo de la livraison')} className="max-h-80 w-full rounded-xl object-cover" />
          </a>
        </section>
      )}
      {isCustomer && !finished && !toConfirm && me?.data?.phone && <TrackByWhatsApp orderId={order.id} />}
      {isCustomer && negotiable && order.status === (errand ? 'ready' : 'pending') && <CancelOrderButton orderId={order.id} kind={order.kind} />}
      {showDriver && (
        <section aria-labelledby="livreur" className="card flex flex-col gap-2 p-4">
          <h2 id="livreur" className="text-sm font-medium text-zinc-500">
            {t('Livré par')}
          </h2>
          <PersonCard card={cards[order.driver_id!]} fallback={t('Votre livreur')} />
        </section>
      )}
      {chat && <OrderChat orderId={order.id} userId={userId} role="customer" initialMessages={chat} />}
      {isCustomer && !errand && finished && <ReorderButton orderId={order.id} />}
      {isCustomer && !errand && !['cancelled', 'failed'].includes(order.status) && <RepeatOrder orderId={order.id} />}
      {isCustomer && errand && finished && (
        <Link href="/envoyer" className="btn-primary">
          <Send aria-hidden className="h-5 w-5" />
          {t('Envoyer un autre colis')}
        </Link>
      )}
      {isCustomer && <ReportForm orderId={order.id} />}
      {delivered && isCustomer && order.driver_id && <RateOrderForm orderId={order.id} who={t('le livreur')} existing={myRating} />}

      <section aria-labelledby="recap" className="card flex flex-col gap-3 p-4">
        <h2 id="recap" className="text-lg font-bold">{t('Récapitulatif')}</h2>
        {errand && (
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            <dt className="text-zinc-500">{t('Départ')}</dt>
            <dd>
              {t(order.pickup_address ?? '')}
              {order.pickup_phone && ` · ${order.pickup_phone}`}
            </dd>
            <dt className="text-zinc-500">{t('Arrivée')}</dt>
            <dd>
              {t(order.delivery_address)}
              {order.recipient_phone && ` · ${order.recipient_phone}`}
            </dd>
            <dt className="text-zinc-500">{order.purchase_budget_dzd ? t('Achats') : t('Colis')}</dt>
            <dd>{order.item_description}</dd>
            {order.purchase_budget_dzd != null && (
              <>
                <dt className="text-zinc-500">{t('Budget')}</dt>
                <dd>{t('jusqu’à {amount}', { amount: formatDzd(order.purchase_budget_dzd, t) })}</dd>
              </>
            )}
          </dl>
        )}
        <ul className="divide-y divide-line border-y border-line empty:hidden">
          {items.map((item) => (
            <li key={item.id} className="flex justify-between gap-3 py-2.5">
              <span>
                {item.quantity} × <bdi>{item.product_name}</bdi>
              </span>
              <span>{formatDzd(item.line_total_dzd, t)}</span>
            </li>
          ))}
        </ul>
        <dl className="grid grid-cols-[1fr_auto] items-baseline gap-x-3 gap-y-1.5">
          {errand && order.purchase_budget_dzd != null && (
            <>
              <dt>{t('Achats (ticket)')}</dt>
              <dd className="text-end">
                {order.purchase_amount_dzd != null ? formatDzd(order.purchase_amount_dzd, t) : t('en attente du ticket')}
              </dd>
            </>
          )}
          {!errand && (
            <>
              <dt>{t('Sous-total')}</dt>
              <dd className="text-end">{formatDzd(order.subtotal_dzd, t)}</dd>
            </>
          )}
          <dt>{t('Livraison')}</dt>
          <dd className="text-end">{formatDzd(order.delivery_fee_dzd, t)}</dd>
          {(order.delivery_discount_dzd ?? 0) > 0 && (
            <>
              <dt>{t('Code promo')}</dt>
              <dd className="text-end tabular-nums"><bdi>{'\u200e'}−{formatDzd(order.delivery_discount_dzd ?? 0, t)}</bdi></dd>
            </>
          )}
          <dt className="text-lg font-bold">{t('Total à payer en espèces')}</dt>
          <dd className="text-end text-xl font-bold whitespace-nowrap tabular-nums">{formatDzd(order.total_dzd, t)}</dd>
        </dl>
        {receiptUrl && (
          <a href={receiptUrl} target="_blank" rel="noopener noreferrer" className="text-action self-start">
            {t('Voir la photo du ticket de caisse')}
          </a>
        )}
        {!errand && <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('Adresse :')} {t(order.delivery_address)}</p>}
        {order.notes && <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('Note :')} {order.notes}</p>}
      </section>
    </>
  )
}

export default async function OrderPage({ params }: Props) {
  const t = await getT()
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6">
      <BackLink href="/" label={t('Retour aux boutiques')} />
      <Suspense fallback={<p className="text-zinc-500">{t('Chargement de la commande…')}</p>}>
        <OrderContent params={params} />
      </Suspense>
    </main>
  )
}

/** Phrase traduite avec un nom isolé dans <bdi> : un nom latin ne casse pas la phrase arabe. */
function WithName({ text, name }: { text: string; name: string }) {
  const [before, after = ''] = text.split('\u0000')
  return (
    <>
      {before}
      <bdi>{name}</bdi>
      {after}
    </>
  )
}
