import { MapPin } from 'lucide-react'
import Link from 'next/link'
import { io } from 'next/cache'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { AddToCartButton } from '@/components/cart/AddToCartButton'
import { CartLink } from '@/components/cart/CartLink'
import { ProductCard } from '@/components/shop/ProductCard'
import { coverFor } from '@/components/shop/ShopCard'
import { getShopWithProducts } from '@/lib/queries/shops'
import { DAY_NAMES, openingLabel, WEEK_ORDER, withinHours } from '@/lib/shop/hours'
import { getT } from '@/lib/i18n/server'

type Props = { params: Promise<{ shopId: string }> }

async function ShopContent({ params }: Props) {
  const t = await getT()
  const { shopId } = await params
  const result = await getShopWithProducts(shopId)
  if (!result) notFound()
  const { shop, products } = result
  await io()
  const now = new Date()
  const canOrder = shop.is_open && withinHours(shop.opening_hours, now)
  const later = shop.is_open && !canOrder ? openingLabel(shop.opening_hours, now, t) : null

  return (
    <>
      <header className="card overflow-hidden">
        <div className={`relative h-32 bg-gradient-to-br sm:h-40 ${coverFor(shop.name)}`}>
          <div aria-hidden className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(255,255,255,.45),transparent_55%)]" />
          <span
            aria-hidden
            className="absolute -bottom-8 start-6 grid h-16 w-16 place-items-center rounded-2xl bg-surface font-display text-3xl font-bold text-zinc-900 shadow-soft ring-4 ring-surface dark:text-white"
          >
            {shop.name.trim()[0]?.toUpperCase() ?? '?'}
          </span>
        </div>
        <div className="flex flex-col gap-1.5 p-4 pt-11">
          <h1 className="text-3xl font-bold first-letter:uppercase"><bdi>{shop.name}</bdi></h1>
          <p className="flex items-center gap-1 text-sm text-zinc-500">
            <MapPin aria-hidden className="h-4 w-4" />
            {shop.address}
          </p>
          {shop.description && <p className="text-zinc-600 dark:text-zinc-400">{shop.description}</p>}
        </div>
      </header>

      {!canOrder && (
        <p role="status" className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          {t('Cette boutique est fermée pour le moment : vous pouvez consulter les produits mais pas commander.')}
          {later && ` ${later}.`}
        </p>
      )}
      {shop.opening_hours && (
        <details className="card p-4 text-sm">
          <summary className="cursor-pointer font-medium">{t('Heures d’ouverture')}</summary>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            {WEEK_ORDER.map((d) => {
              const h = shop.opening_hours![d]
              return (
                <div key={d} className="contents">
                  <dt className="text-zinc-500">{t(DAY_NAMES[d])}</dt>
                  <dd className="tabular-nums">{h ? `${h.open} – ${h.close}` : t('Fermé')}</dd>
                </div>
              )
            })}
          </dl>
        </details>
      )}

      {products.length === 0 ? (
        <p className="text-zinc-500">{t('Aucun produit disponible.')}</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {products.map((product) => (
            <li key={product.id}>
              <ProductCard
                product={product}
                now={now}
                action={<AddToCartButton product={product} shopName={shop.name} disabled={!canOrder} />}
              />
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

export default async function ShopPage({ params }: Props) {
  const t = await getT()
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6">
      <div className="flex items-center justify-between">
        <Link href="/" className="text-sm font-semibold text-link hover:underline">
          {t('← Toutes les boutiques')}
        </Link>
        <CartLink />
      </div>
      <Suspense fallback={<p className="text-zinc-500">{t('Chargement…')}</p>}>
        <ShopContent params={params} />
      </Suspense>
    </main>
  )
}
