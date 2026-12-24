import { Package, ReceiptText } from 'lucide-react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { RouteArt } from '@/components/layout/RouteArt'
import { EnableNotifications } from '@/components/notifications/EnableNotifications'
import { CategoryIcon } from '@/components/shop/CategoryIcon'
import { OpenToggle } from '@/components/shop/OpenToggle'
import { ShopDetailsForm } from '@/components/shop/ShopDetailsForm'
import { PointsCard } from '@/components/points/PointsCard'
import { requireRole } from '@/lib/auth/require-role'
import { countMyProducts, countPendingOrders, getMyShop } from '@/lib/queries/boutique'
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
          <h1 className="text-3xl leading-tight font-bold text-balance">{t('Ouvrir ma boutique')}</h1>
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
    countMyProducts(supabase, shop.id),
    countPendingOrders(supabase, shop.id),
    getMyPoints(supabase),
  ])

  return (
    <>
      <header className="panel flex items-center gap-4 p-5">
        <RouteArt />
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white text-[#24395c]">
          <CategoryIcon category={shop.category} className="h-7 w-7" />
        </span>
        <h1 className="pe-14 text-2xl leading-tight font-bold text-balance"><bdi>{shop.name}</bdi></h1>
      </header>
      {!shop.is_active && (
        <p role="alert" className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-300">
          {t('Votre boutique a été désactivée par l’équipe Wassalli. Contactez le support.')}
        </p>
      )}
      {shop.is_active && <OpenToggle isOpen={shop.is_open} />}
      <EnableNotifications reason={t('Soyez prévenu à chaque nouvelle commande.')} />
      <section className="grid grid-cols-2 gap-3">
        <Link href="/boutique/orders" className={`rounded-3xl p-4 transition ${pending > 0 ? 'bg-accent text-accent-fg hover:bg-accent-hover' : 'card hover:shadow-lift'}`}>
          <ReceiptText aria-hidden className={`h-6 w-6 ${pending > 0 ? '' : 'text-link'}`} />
          <p className="mt-3 text-4xl leading-none font-extrabold tabular-nums">{pending}</p>
          <p className={`mt-1 text-sm ${pending > 0 ? 'font-semibold' : 'text-zinc-500'}`}>{t(pending > 1 ? 'commandes à traiter' : 'commande à traiter')}</p>
        </Link>
        <Link href="/boutique/products" className="card p-4 transition hover:shadow-lift">
          <Package aria-hidden className="h-6 w-6 text-link" />
          <p className="mt-3 text-4xl leading-none font-extrabold tabular-nums">{products.onSale}</p>
          <p className="mt-1 text-sm text-zinc-500">
            {t(products.onSale > 1 ? 'produits en vente sur {n}' : 'produit en vente sur {n}', { n: products.total })}
          </p>
        </Link>
      </section>
      {points && <PointsCard points={points} role="boutique" now={new Date()} t={t} />}
      {products.total === 0 && (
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
