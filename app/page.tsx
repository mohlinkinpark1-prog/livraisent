import Link from 'next/link'
import { Suspense } from 'react'
import { CartLink } from '@/components/cart/CartLink'
import { ShopCard } from '@/components/shop/ShopCard'
import { getOpenShops } from '@/lib/queries/shops'

async function ShopList() {
  const shops = await getOpenShops()
  if (shops.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-zinc-300 p-6 text-center text-zinc-500 dark:border-zinc-700">
        Aucune boutique ouverte pour le moment. Revenez un peu plus tard.
      </p>
    )
  }
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {shops.map((shop) => (
        <li key={shop.id}>
          <ShopCard shop={shop} />
        </li>
      ))}
    </ul>
  )
}

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 p-4 sm:p-8">
      <header className="flex flex-col gap-1">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-semibold">Livraisent</h1>
          <CartLink />
        </div>
        <p className="text-zinc-600 dark:text-zinc-400">
          Vos boutiques de quartier, livrées chez vous. Paiement à la livraison.
        </p>
      </header>
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">Boutiques ouvertes</h2>
        <Suspense fallback={<p className="text-zinc-500">Chargement des boutiques…</p>}>
          <ShopList />
        </Suspense>
      </section>
      <footer className="mt-auto border-t border-zinc-200 pt-4 text-sm dark:border-zinc-800">
        <Link href="/boutique" className="text-emerald-700 underline dark:text-emerald-400">
          Vous êtes commerçant ? Ouvrez ou gérez votre boutique
        </Link>
      </footer>
    </main>
  )
}
