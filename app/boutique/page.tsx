import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { BoutiqueNav } from '@/components/shop/BoutiqueNav'
import { OpenToggle } from '@/components/shop/OpenToggle'
import { ShopDetailsForm } from '@/components/shop/ShopDetailsForm'
import { requireRole } from '@/lib/auth/require-role'
import { countPendingOrders, getMyProducts, getMyShop } from '@/lib/queries/boutique'
import { createServerSupabase } from '@/lib/supabase/server'

async function BoutiqueHome() {
  // Un client voit le formulaire d'inscription, une boutique son tableau de bord.
  const profile = await requireRole(['client', 'boutique'], '/boutique')

  if (profile.role === 'client') {
    return (
      <>
        <header>
          <h1 className="text-2xl font-semibold">Ouvrir ma boutique</h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Vendez vos produits aux clients du quartier : ils commandent, un livreur vient chercher la commande et vous remet
            l’argent en espèces.
          </p>
        </header>
        <ShopDetailsForm />
      </>
    )
  }

  const supabase = await createServerSupabase()
  const shop = await getMyShop(supabase, profile.id)
  if (!shop) notFound()
  const [products, pending] = await Promise.all([getMyProducts(supabase, shop.id), countPendingOrders(supabase, shop.id)])
  const onSale = products.filter((p) => p.is_available).length

  return (
    <>
      <header className="flex flex-col gap-3">
        <h1 className="text-2xl font-semibold">{shop.name}</h1>
        <BoutiqueNav current="/boutique" />
      </header>
      {!shop.is_active && (
        <p role="alert" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-300">
          Votre boutique a été désactivée par l’équipe Livraisent. Contactez le support.
        </p>
      )}
      {shop.is_active && <OpenToggle isOpen={shop.is_open} />}
      <section className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
          <p className="text-3xl font-semibold">{pending}</p>
          <p className="text-sm text-zinc-500">commande{pending > 1 ? 's' : ''} en attente</p>
        </div>
        <Link href="/boutique/products" className="rounded-xl border border-zinc-200 p-4 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-900">
          <p className="text-3xl font-semibold">{onSale}</p>
          <p className="text-sm text-zinc-500">
            produit{onSale > 1 ? 's' : ''} en vente sur {products.length}
          </p>
        </Link>
      </section>
      {products.length === 0 && (
        <p className="text-sm">
          Commencez par{' '}
          <Link href="/boutique/products" className="text-emerald-700 underline dark:text-emerald-400">
            ajouter vos produits
          </Link>
          , puis ouvrez la boutique.
        </p>
      )}
    </>
  )
}

export default function BoutiquePage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 p-4 sm:p-8">
      <Link href="/" className="text-sm text-emerald-700 underline dark:text-emerald-400">
        ← Accueil
      </Link>
      <Suspense fallback={<p className="text-zinc-500">Chargement…</p>}>
        <BoutiqueHome />
      </Suspense>
    </main>
  )
}
