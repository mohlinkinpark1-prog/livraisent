import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { AddToCartButton } from '@/components/cart/AddToCartButton'
import { CartLink } from '@/components/cart/CartLink'
import { ProductCard } from '@/components/shop/ProductCard'
import { getShopWithProducts } from '@/lib/queries/shops'

type Props = { params: Promise<{ shopId: string }> }

async function ShopContent({ params }: Props) {
  const { shopId } = await params
  const result = await getShopWithProducts(shopId)
  if (!result) notFound()
  const { shop, products } = result

  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">{shop.name}</h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{shop.address}</p>
        {shop.description && <p className="text-zinc-600 dark:text-zinc-400">{shop.description}</p>}
      </header>

      {!shop.is_open && (
        <p role="status" className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          Cette boutique est fermée pour le moment : vous pouvez consulter les produits mais pas commander.
        </p>
      )}

      {products.length === 0 ? (
        <p className="text-zinc-500">Aucun produit disponible.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {products.map((product) => (
            <li key={product.id}>
              <ProductCard
                product={product}
                action={<AddToCartButton product={product} shopName={shop.name} disabled={!shop.is_open} />}
              />
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

export default function ShopPage({ params }: Props) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 p-4 sm:p-8">
      <div className="flex items-center justify-between">
        <Link href="/" className="text-sm text-emerald-700 underline dark:text-emerald-400">
          ← Toutes les boutiques
        </Link>
        <CartLink />
      </div>
      <Suspense fallback={<p className="text-zinc-500">Chargement…</p>}>
        <ShopContent params={params} />
      </Suspense>
    </main>
  )
}
