import { Banknote, Bike, Clock, MapPinned, Store } from 'lucide-react'
import Link from 'next/link'
import { io } from 'next/cache'
import { Suspense } from 'react'
import { ShopCard } from '@/components/shop/ShopCard'
import { getT } from '@/lib/i18n/server'
import { ProductCard } from '@/components/shop/ProductCard'
import { getOpenShops, getPromotions } from '@/lib/queries/shops'

async function Promotions() {
  const t = await getT()
  await io() // l'heure ci-dessous est celle de la requête, pas du prérendu
  const now = new Date()
  const promos = await getPromotions(undefined, now)
  if (promos.length === 0) return null
  return (
    <section className="flex flex-col gap-4">
      <div>
        <h2 className="text-2xl font-bold">{t('Promotions')}</h2>
        <p className="text-zinc-500">{t('Les bonnes affaires des boutiques ouvertes.')}</p>
      </div>
      {/* mobile : défilement horizontal pour ne pas repousser la suite de la page */}
      <ul className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-4 sm:overflow-visible sm:px-0 sm:pb-0">
        {promos.map((p) => (
          <li key={p.id} className="w-[78%] shrink-0 snap-start sm:w-auto">
            <Link href={`/shops/${p.shop_id}`} className="block h-full">
              <ProductCard
                product={p}
                now={now}
                action={<span className="text-sm font-semibold text-link"><bdi>{p.shop?.name}</bdi> →</span>}
              />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

async function ShopList() {
  const [shops, t] = await Promise.all([getOpenShops(), getT()])
  await io()
  const now = new Date()
  if (shops.length === 0) {
    return (
      <p className="card p-4 text-center text-zinc-500">{t('Aucune boutique ouverte pour le moment. Revenez un peu plus tard.')}</p>
    )
  }
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {shops.map((shop) => (
        <li key={shop.id}>
          <ShopCard shop={shop} t={t} now={now} />
        </li>
      ))}
    </ul>
  )
}

function ShopListSkeleton({ label }: { label: string }) {
  return (
    <ul aria-label={label} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {[0, 1, 2].map((i) => (
        <li key={i} className="card h-56 animate-pulse bg-zinc-100 dark:bg-zinc-900" />
      ))}
    </ul>
  )
}

const PERKS = [
  { icon: Banknote, title: 'Paiement à la livraison', text: 'En espèces, au livreur.' },
  { icon: MapPinned, title: 'Suivi en direct', text: 'Votre livreur sur la carte.' },
  { icon: Clock, title: 'Rapide', text: 'Les boutiques de votre quartier.' },
]

export default async function Home() {
  const t = await getT()
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-4 pt-6 pb-10 sm:pt-10">
      <section className="relative overflow-hidden rounded-[2rem] bg-zinc-950 px-5 py-6 text-white sm:px-10 sm:py-12">
        <div aria-hidden className="absolute -top-24 -end-16 h-72 w-72 rounded-full bg-brand opacity-70 blur-3xl" />
        <div aria-hidden className="absolute -bottom-28 start-1/3 h-64 w-64 rounded-full bg-accent opacity-40 blur-3xl" />
        <div className="relative flex max-w-xl flex-col gap-3 sm:gap-4">
          <span className="w-fit rounded-full bg-white/10 px-3 py-1 text-xs font-semibold tracking-wide ring-1 ring-white/15 backdrop-blur">
            {t('Livraison locale en Algérie')}
          </span>
          <h1 className="text-3xl leading-[1.1] sm:text-5xl">
            {t('Courses ou colis,')}
            <br />
            <span className="bg-gradient-to-r from-orange-300 via-amber-200 to-white bg-clip-text text-transparent">{t('livrés en 30 min.')}</span>
          </h1>
          <p className="text-sm text-white/70 sm:text-base">
            {t('Épicerie, pain, téléphone ou colis à déposer : un livreur du quartier s’en charge, et vous payez en espèces à la porte.')}
          </p>
          <div className="flex flex-wrap gap-3">
            <a href="#boutiques" className="btn-primary">
              {t('Voir les boutiques')}
            </a>
            <Link href="/envoyer" className="inline-flex min-h-12 items-center rounded-full bg-white px-5 font-semibold text-zinc-950 transition hover:bg-white/90">
              {t('Envoyer un colis')}
            </Link>
            {/* sur mobile, « Devenir livreur » reste en bas de page : le haut va droit aux boutiques */}
            <Link href="/signup?as=livreur" className="hidden min-h-12 items-center rounded-full px-5 font-semibold ring-1 ring-white/25 transition hover:bg-white/10 sm:inline-flex">
              {t('Devenir livreur')}
            </Link>
          </div>
        </div>
      </section>

      {/* Mobile : trois atouts compacts sur une ligne ; ordinateur : cartes détaillées */}
      <ul className="-mt-4 grid grid-cols-3 gap-2 sm:gap-3">
        {PERKS.map(({ icon: Icon, title, text }) => (
          <li key={title} className="card flex flex-col items-center gap-1.5 p-3 text-center sm:flex-row sm:gap-4 sm:p-4 sm:text-start">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-2xl bg-brand-soft text-link sm:h-11 sm:w-11">
              <Icon aria-hidden className="h-5 w-5" />
            </span>
            <span>
              <span className="block text-xs leading-tight font-semibold sm:text-base">{t(title)}</span>
              <span className="hidden text-sm text-zinc-500 sm:block">{t(text)}</span>
            </span>
          </li>
        ))}
      </ul>

      <section id="boutiques" className="flex scroll-mt-24 flex-col gap-4">
        <div>
          <h2 className="text-2xl font-bold">{t('Boutiques ouvertes')}</h2>
          <p className="text-zinc-500">{t('Choisissez, commandez, c’est livré.')}</p>
        </div>
        <Suspense fallback={<ShopListSkeleton label={t('Chargement des boutiques')} />}>
          <ShopList />
        </Suspense>
      </section>

      <Suspense fallback={null}>
        <Promotions />
      </Suspense>

      <section className="grid gap-4 sm:grid-cols-2">
        <Link href="/signup?as=boutique" className="card flex items-center gap-4 p-4 transition hover:-translate-y-0.5 hover:shadow-[var(--shadow-lift)]">
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white">
            <Store aria-hidden className="h-6 w-6" />
          </span>
          <span>
            <span className="block font-display text-lg font-bold">{t('Vous êtes commerçant ?')}</span>
            <span className="block text-sm text-zinc-500">{t('Ouvrez votre boutique en ligne gratuitement.')}</span>
          </span>
        </Link>
        <Link href="/signup?as=livreur" className="card flex items-center gap-4 p-4 transition hover:-translate-y-0.5 hover:shadow-[var(--shadow-lift)]">
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-orange-500 to-rose-600 text-white">
            <Bike aria-hidden className="h-6 w-6" />
          </span>
          <span>
            <span className="block font-display text-lg font-bold">{t('Envie de livrer ?')}</span>
            <span className="block text-sm text-zinc-500">{t('Gagnez de l’argent à votre rythme, près de chez vous.')}</span>
          </span>
        </Link>
      </section>
    </main>
  )
}
