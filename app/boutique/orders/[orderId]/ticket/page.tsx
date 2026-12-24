import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { BackLink } from '@/components/layout/BackLink'
import { PrintButton } from '@/components/shop/PrintButton'
import { requireRole } from '@/lib/auth/require-role'
import { dateLocale } from '@/lib/i18n/core'
import { getLocale, getT } from '@/lib/i18n/server'
import { formatDzd } from '@/lib/money'
import { getMyShop } from '@/lib/queries/boutique'
import { createServerSupabase } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Bon de commande · Wassalli' }

type Props = { params: Promise<{ orderId: string }> }

type TicketOrder = {
  id: string
  created_at: string
  subtotal_dzd: number
  delivery_fee_dzd: number
  delivery_discount_dzd?: number
  total_dzd: number
  shop_amount_dzd: number
  delivery_address: string
  notes: string | null
  items: Array<{ product_name: string; quantity: number; unit_price_dzd: number; line_total_dzd: number }>
}

async function Ticket({ params }: Props) {
  const { orderId } = await params
  const profile = await requireRole('boutique', `/boutique/orders/${orderId}/ticket`)
  const supabase = await createServerSupabase()
  const shop = await getMyShop(supabase, profile.id)
  if (!shop || !/^[0-9a-f-]{36}$/i.test(orderId)) notFound()
  const { data } = await supabase
    .from('orders')
    .select('id, created_at, subtotal_dzd, delivery_fee_dzd, delivery_discount_dzd, total_dzd, shop_amount_dzd, delivery_address, notes, items:order_items(product_name, quantity, unit_price_dzd, line_total_dzd)')
    .eq('id', orderId)
    .eq('shop_id', shop.id)
    .maybeSingle()
  const order = data as TicketOrder | null
  if (!order) notFound()
  const t = await getT()
  const locale = await getLocale()
  const when = new Date(order.created_at).toLocaleString(dateLocale(locale), {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Africa/Algiers',
  })

  return (
    <>
      <div className="flex items-center justify-between gap-2 print:hidden">
        <BackLink href="/boutique/orders" label={t('Commandes')} />
        <PrintButton />
      </div>
      {/* Largeur d'un ticket de caisse (80 mm) ; à l'impression, noir sur blanc sans marges */}
      <article className="mx-auto w-full max-w-[80mm] bg-white p-3 font-mono text-[13px] leading-snug text-black shadow print:max-w-none print:p-0 print:shadow-none">
        <header className="border-b border-dashed border-black pb-2 text-center">
          <p className="text-base font-bold">{shop.name}</p>
          <p>{shop.address}</p>
          {shop.phone && <p>{shop.phone}</p>}
        </header>
        <p className="mt-2 flex justify-between">
          <span>{t('N°')} {order.id.slice(0, 8)}</span>
          <span>{when}</span>
        </p>
        <table className="mt-2 w-full border-y border-dashed border-black">
          <tbody>
            {order.items.map((item, i) => (
              <tr key={i} className="align-top">
                <td className="py-0.5 pe-1 tabular-nums">{item.quantity}×</td>
                <td className="py-0.5">{item.product_name}</td>
                <td className="py-0.5 text-end tabular-nums whitespace-nowrap">{formatDzd(item.line_total_dzd)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-2">
          <dt>{t('Sous-total')}</dt>
          <dd className="text-end tabular-nums">{formatDzd(order.subtotal_dzd)}</dd>
          <dt>{t('Livraison')}</dt>
          <dd className="text-end tabular-nums">{formatDzd(order.delivery_fee_dzd)}</dd>
          {(order.delivery_discount_dzd ?? 0) > 0 && (
            <>
              <dt>{t('Code promo')}</dt>
              <dd className="text-end tabular-nums"><bdi>−{formatDzd(order.delivery_discount_dzd ?? 0)}</bdi></dd>
            </>
          )}
          <dt className="font-bold">{t('Total à encaisser')}</dt>
          <dd className="text-end font-bold tabular-nums">{formatDzd(order.total_dzd)}</dd>
          <dt>{t('Part boutique')}</dt>
          <dd className="text-end tabular-nums">{formatDzd(order.shop_amount_dzd)}</dd>
        </dl>
        <div className="mt-2 border-t border-dashed border-black pt-2">
          <p>
            <span className="font-bold">{t('Livraison :')} </span>
            {order.delivery_address}
          </p>
          {order.notes && (
            <p>
              <span className="font-bold">{t('Indications :')} </span>
              {order.notes}
            </p>
          )}
        </div>
        <p className="mt-3 text-center">{t('Merci pour votre commande !')} · Wassalli</p>
      </article>
    </>
  )
}

export default async function TicketPage(props: Props) {
  const t = await getT()
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6 print:p-0">
      <Suspense fallback={<p className="text-zinc-500">{t('Chargement…')}</p>}>
        <Ticket {...props} />
      </Suspense>
    </main>
  )
}
