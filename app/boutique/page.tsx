import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { EnableNotifications } from '@/components/notifications/EnableNotifications'
import { OpenToggle } from '@/components/shop/OpenToggle'
import { ShopDetailsForm } from '@/components/shop/ShopDetailsForm'
import { PointsCard } from '@/components/points/PointsCard'
import { requireRole } from '@/lib/auth/require-role'
import { countPendingOrders, getMyProducts, getMyShop } from '@/lib/queries/boutique'
import { getMyPoints } from '@/lib/queries/points'
import { createServerSupabase } from '@/lib/supabase/server'
import { getT } from '@/lib/i18n/server'

async function BoutiqueHome() {
  const t = await getT()
  // Un client voit le formulaire d'inscription, une boutique son tableau de bord.
  const profile = await requireRole(['client', 'boutique'], '/boutique')

  if (profile.role === 'client') {
    return (
      <>
        <header>
          <h1 className="text-3xl font-bold">{t('Ouvrir ma boutique')}</h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {t('Un livreur vient chercher chaque commande et vous remet l’argent en espèces.')}
          </p>
        </header>
        <ShopDetailsForm />
      </>
    )
  }

  const supabase = await createServerSupabase() // appelle io() : l'heure ci-dessous est lue à la requête
  const shop = await getMyShop(supabase, profile.id)
  if (!shop) notFound()
  const [products, pending, points] = await Promise.all([
    getMyProducts(supabase, shop.id),
    countPendingOrders(supabase, shop.id),
    getMyPoints(supabase),
  ])
  const onSale = products.filter((p) => p.is_available).length

  return (
    <>
      <header className="flex flex-col gap-3">
        <h1 className="text-3xl font-bold"><bdi>{shop.name}</bdi></h1>
      </header>
      {!shop.is_active && (
        <p role="alert" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-300">
          {t('Votre boutique a été désactivée par l’équipe Wassalli. Contactez le support.')}
        </p>
      )}
      {shop.is_active && <OpenToggle isOpen={shop.is_open} />}
      {points && <PointsCard points={points} role="boutique" now={new Date()} t={t} />}
      <EnableNotifications reason={t('Soyez prévenu à chaque nouvelle commande.')} />
      <section className="grid grid-cols-2 gap-3">
        <Link href="/boutique/orders" className="rounded-xl border border-zinc-200 p-4 hover:bg-brand-soft dark:border-zinc-800">
          <p className="text-3xl font-semibold">{pending}</p>
          <p className="text-sm text-zinc-500">{t(pending > 1 ? 'commandes à traiter' : 'commande à traiter')}</p>
        </Link>
        <Link href="/boutique/products" className="rounded-xl border border-zinc-200 p-4 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-900">
          <p className="text-3xl font-semibold">{onSale}</p>
          <p className="text-sm text-zinc-500">
            {t(onSale > 1 ? 'produits en vente sur {n}' : 'produit en vente sur {n}', { n: products.length })}
          </p>
        </Link>
      </section>
      {products.length === 0 && (
        <p className="text-sm">
          {t('Commencez par')}{' '}
          <Link href="/boutique/products" className="text-link underline">
            {t('ajouter vos produits')}
          </Link>
          {t(', puis ouvrez la boutique.')}
        </p>
      )}
    </>
  )
}

export default async function BoutiquePage() {
  const t = await getT()
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6">
      <Suspense fallback={<p className="text-zinc-500">{t('Chargement…')}</p>}>
        <BoutiqueHome />
      </Suspense>
    </main>
  )
}
