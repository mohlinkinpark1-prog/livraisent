import { io } from 'next/cache'
import { ChevronRight } from 'lucide-react'
import Link from 'next/link'
import { Suspense } from 'react'
import { BackLink } from '@/components/layout/BackLink'
import { AddToCartButton } from '@/components/cart/AddToCartButton'
import { CartLink } from '@/components/cart/CartLink'
import { SearchForm } from '@/components/search/SearchForm'
import { ProductCard } from '@/components/shop/ProductCard'
import { getT, pageTitle } from '@/lib/i18n/server'
import { searchProducts, searchShops } from '@/lib/queries/shops'
import { withinHours } from '@/lib/shop/hours'

export const generateMetadata = pageTitle('Recherche')

type Props = { searchParams: Promise<{ q?: string | string[] }> }

async function Results({ searchParams }: Props) {
  const t = await getT()
  const raw = (await searchParams).q
  const q = (Array.isArray(raw) ? raw[0] : raw)?.trim().slice(0, 80) ?? ''
  if (q.length < 2) {
    return (
      <>
        <SearchForm t={t} />
        <p className="text-zinc-500">{t('Tapez au moins 2 lettres : un produit, une marque ou une boutique.')}</p>
      </>
    )
  }
  const [products, shops] = await Promise.all([searchProducts(q), searchShops(q)])
  await io() // l'heure ci-dessous est celle de la requête
  const now = new Date()
  return (
    <>
      <SearchForm t={t} defaultValue={q} />
      {shops.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-lg font-bold">{t('Boutiques')}</h2>
          <ul className="flex flex-wrap gap-2">
            {shops.map((s) => (
              <li key={s.id}>
                <Link href={`/shops/${s.id}`} className="chip">
                  <bdi>{s.name}</bdi> <ChevronRight aria-hidden className="inline h-4 w-4 rtl:rotate-180" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">
          {products.length === 0
            ? t('Aucun produit trouvé pour « {q} »', { q })
            : t(products.length > 1 ? '{n} produits trouvés' : '{n} produit trouvé', { n: products.length })}
        </h2>
        {products.length === 0 ? (
          <p className="text-zinc-500">
            {t('Essayez un mot plus court ou')}{' '}
            <Link href="/#boutiques" className="text-link underline">
              {t('parcourez les boutiques')}
            </Link>
            .
          </p>
        ) : (
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {products.map((p) => {
              const canOrder = p.shop.is_open && withinHours(p.shop.opening_hours ?? null, now)
              return (
                <li key={p.id}>
                  <ProductCard
                    t={t}
                    product={p}
                    now={now}
                    action={
                      <span className="flex flex-col items-end gap-1">
                        <Link href={`/shops/${p.shop.id}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-link hover:underline">
                          <bdi>{p.shop.name}</bdi> <ChevronRight aria-hidden className="inline h-4 w-4 rtl:rotate-180" />
                        </Link>
                        <AddToCartButton product={p} shopName={p.shop.name} disabled={!canOrder} />
                      </span>
                    }
                  />
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </>
  )
}

export default async function SearchPage({ searchParams }: Props) {
  const t = await getT()
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6">
      <div className="flex items-center justify-between">
        <BackLink href="/" label={t('Toutes les boutiques')} />
        <CartLink />
      </div>
      <h1 className="text-3xl leading-tight font-bold text-balance">{t('Recherche')}</h1>
      <Suspense fallback={<p className="text-zinc-500">{t('Recherche…')}</p>}>
        <Results searchParams={searchParams} />
      </Suspense>
    </main>
  )
}
