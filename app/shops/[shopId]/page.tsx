import { Heart, MapPin } from 'lucide-react'
import { io } from 'next/cache'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { BackLink } from '@/components/layout/BackLink'
import { AddToCartButton } from '@/components/cart/AddToCartButton'
import { CartLink } from '@/components/cart/CartLink'
import { FavoriteButton } from '@/components/shop/FavoriteButton'
import { ProductCard } from '@/components/shop/ProductCard'
import { CategoryIcon } from '@/components/shop/CategoryIcon'
import { isFavorite } from '@/lib/queries/favorites'
import { getShopWithProducts } from '@/lib/queries/shops'
import { DAY_NAMES, openingLabel, WEEK_ORDER, withinHours } from '@/lib/shop/hours'
import { getT } from '@/lib/i18n/server'
import { createServerSupabase } from '@/lib/supabase/server'

type Props = { params: Promise<{ shopId: string }> }

/** Le cœur ; sans compte, il mène à la connexion puis revient ici. */
async function Favorite({ shopId }: { shopId: string }) {
  const supabase = await createServerSupabase()
  const { data } = await supabase.auth.getClaims()
  if (data?.claims?.sub) return <FavoriteButton shopId={shopId} initial={await isFavorite(supabase, shopId)} />
  const t = await getT()
  return (
    <Link href={`/login?next=/shops/${shopId}`} className="btn-ghost">
      <Heart aria-hidden className="h-5 w-5" />
      {t('Ajouter aux favoris')}
    </Link>
  )
}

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
      <header className="card flex items-start gap-4 p-4 sm:p-5">
        <span className="neu-inset grid h-16 w-16 shrink-0 place-items-center rounded-2xl text-link">
          <CategoryIcon category={shop.category} className="h-8 w-8" />
        </span>
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-2xl leading-tight font-bold first-letter:uppercase sm:text-3xl"><bdi>{shop.name}</bdi></h1>
          <p className="flex items-center gap-1 text-sm text-zinc-500">
            <MapPin aria-hidden className="h-4 w-4 shrink-0" />
            {t(shop.address)}
          </p>
          {shop.max_distance_km && <p className="text-sm text-zinc-500">{t('Livre jusqu’à {n} km', { n: shop.max_distance_km })}</p>}
          {shop.description && <p className="text-zinc-600 dark:text-zinc-400">{shop.description}</p>}
          <div className="mt-2 flex min-h-11 flex-col items-start gap-1">
            <Suspense fallback={null}>
              <Favorite shopId={shop.id} />
            </Suspense>
          </div>
        </div>
      </header>

      {!canOrder && (
        <p role="status" className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          {t('Cette boutique est fermée pour le moment.')}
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
                t={t}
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
        <BackLink href="/" label={t('Toutes les boutiques')} />
        <CartLink />
      </div>
      <Suspense fallback={<p className="text-zinc-500">{t('Chargement…')}</p>}>
        <ShopContent params={params} />
      </Suspense>
    </main>
  )
}
