import { Heart, MapPin, Search } from 'lucide-react'
import { io } from 'next/cache'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { RouteArt } from '@/components/layout/RouteArt'
import { BackLink } from '@/components/layout/BackLink'
import { AddToCartButton } from '@/components/cart/AddToCartButton'
import { CartLink } from '@/components/cart/CartLink'
import { FavoriteButton } from '@/components/shop/FavoriteButton'
import { ProductCard } from '@/components/shop/ProductCard'
import { CategoryIcon } from '@/components/shop/CategoryIcon'
import { isFavorite } from '@/lib/queries/favorites'
import { getShopWithProducts, SHOP_PAGE_SIZE } from '@/lib/queries/shops'
import { DAY_NAMES, openingLabel, WEEK_ORDER, withinHours } from '@/lib/shop/hours'
import { getT } from '@/lib/i18n/server'
import { createServerSupabase } from '@/lib/supabase/server'

type Search = { q?: string | string[]; n?: string | string[] }
type Props = { params: Promise<{ shopId: string }>; searchParams: Promise<Search> }

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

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

async function ShopContent({ params, searchParams }: Props) {
  const t = await getT()
  const { shopId } = await params
  const search = await searchParams
  const query = first(search.q)?.trim().slice(0, 80) ?? ''
  const limit = Number.parseInt(first(search.n) ?? '', 10) || SHOP_PAGE_SIZE
  const result = await getShopWithProducts(shopId, undefined, { limit, query })
  if (!result) notFound()
  const { shop, products, hasMore } = result
  const moreHref = `/shops/${shop.id}?${new URLSearchParams({ ...(query && { q: query }), n: String(products.length + SHOP_PAGE_SIZE) })}`
  await io()
  const now = new Date()
  const canOrder = shop.is_open && withinHours(shop.opening_hours, now)
  const later = shop.is_open && !canOrder ? openingLabel(shop.opening_hours, now, t) : null

  return (
    <>
      <header className="panel flex flex-col gap-4 p-5">
        <RouteArt />
        <div className="flex items-start gap-4 pe-14">
        <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-white text-[#24395c]">
          <CategoryIcon category={shop.category} className="h-8 w-8" />
        </span>
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-2xl leading-tight font-bold first-letter:uppercase sm:text-3xl"><bdi>{shop.name}</bdi></h1>
          <p className="flex items-start gap-1 text-sm text-brand-muted">
            <MapPin aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
            <bdi>{t(shop.address)}</bdi>
          </p>
          {shop.max_distance_km && <p className="text-sm text-brand-muted">{t('Livre jusqu’à {n} km', { n: shop.max_distance_km })}</p>}
          {shop.description && <p className="text-white">{shop.description}</p>}
        </div>
        </div>
          <div className="flex min-h-11 flex-col items-start gap-1">
            <Suspense fallback={null}>
              <Favorite shopId={shop.id} />
            </Suspense>
          </div>
      </header>

      {!canOrder && (
        <p role="status" className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          {t('Cette boutique est fermée pour le moment.')}
          {later && ` ${later}.`}
        </p>
      )}
      {shop.opening_hours && (
        <details className="card px-4 py-1 text-sm">
          <summary className="cursor-pointer font-medium">{t('Heures d’ouverture')}</summary>
          <dl className="mt-1 mb-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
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

      {(hasMore || query || products.length > SHOP_PAGE_SIZE) && (
        <form action={`/shops/${shop.id}`} method="get" role="search" className="flex gap-2">
          <input
            type="search"
            name="q"
            defaultValue={query}
            maxLength={80}
            aria-label={t('Chercher dans cette boutique')}
            placeholder={t('Chercher dans cette boutique')}
            className="min-w-0 flex-1 rounded-full border bg-field px-4 py-3 text-base text-foreground"
          />
          <button type="submit" aria-label={t('Chercher')} className="btn-primary min-h-11">
            <Search aria-hidden className="h-5 w-5" />
          </button>
        </form>
      )}

      {products.length === 0 ? (
        <p className="text-zinc-500">{query ? t('Aucun produit trouvé pour « {q} »', { q: query }) : t('Aucun produit disponible.')}</p>
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
      {hasMore && (
        <Link href={moreHref} scroll={false} className="btn-ghost self-center">
          {t('Voir plus de produits')}
        </Link>
      )}
    </>
  )
}

export default async function ShopPage({ params, searchParams }: Props) {
  const t = await getT()
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6">
      <div className="flex items-center justify-between">
        <BackLink href="/" label={t('Toutes les boutiques')} />
        <CartLink />
      </div>
      <Suspense fallback={<p className="text-zinc-500">{t('Chargement…')}</p>}>
        <ShopContent params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  )
}
