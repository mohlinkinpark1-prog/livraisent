import { Banknote, Bike, Clock, MapPinned, Store } from 'lucide-react'
import Link from 'next/link'
import { Suspense } from 'react'
import { ShopCard } from '@/components/shop/ShopCard'
import { getOpenShops } from '@/lib/queries/shops'

async function ShopList() {
  const shops = await getOpenShops()
  if (shops.length === 0) {
    return (
      <p className="card p-8 text-center text-zinc-500">Aucune boutique ouverte pour le moment. Revenez un peu plus tard.</p>
    )
  }
  return (
    <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {shops.map((shop) => (
        <li key={shop.id}>
          <ShopCard shop={shop} />
        </li>
      ))}
    </ul>
  )
}

function ShopListSkeleton() {
  return (
    <ul aria-label="Chargement des boutiques" className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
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

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-14 px-4 pt-6 pb-10 sm:pt-10">
      <section className="relative overflow-hidden rounded-[2rem] bg-zinc-950 px-6 py-12 text-white sm:px-12 sm:py-16">
        <div aria-hidden className="absolute -top-24 -right-16 h-72 w-72 rounded-full bg-brand opacity-70 blur-3xl" />
        <div aria-hidden className="absolute -bottom-28 left-1/3 h-64 w-64 rounded-full bg-accent opacity-40 blur-3xl" />
        <div className="relative flex max-w-xl flex-col gap-5">
          <span className="w-fit rounded-full bg-white/10 px-3 py-1 text-xs font-semibold tracking-wide ring-1 ring-white/15 backdrop-blur">
            Livraison locale en Algérie
          </span>
          <h1 className="text-4xl leading-[1.05] sm:text-6xl">
            Votre quartier,
            <br />
            <span className="bg-gradient-to-r from-orange-300 via-amber-200 to-white bg-clip-text text-transparent">livré chez vous.</span>
          </h1>
          <p className="text-lg text-white/70">
            Commandez dans les boutiques près de chez vous, suivez le livreur en direct et payez à la porte.
          </p>
          <div className="flex flex-wrap gap-3">
            <a href="#boutiques" className="btn-primary">
              Voir les boutiques
            </a>
            <Link href="/envoyer" className="inline-flex min-h-12 items-center rounded-full bg-white px-5 font-semibold text-zinc-950 transition hover:bg-white/90">
              Envoyer un colis
            </Link>
            <Link href="/signup?as=livreur" className="inline-flex min-h-12 items-center rounded-full px-5 font-semibold ring-1 ring-white/25 transition hover:bg-white/10">
              Devenir livreur
            </Link>
          </div>
        </div>
      </section>

      <ul className="-mt-6 grid gap-3 sm:grid-cols-3">
        {PERKS.map(({ icon: Icon, title, text }) => (
          <li key={title} className="card flex items-center gap-4 p-4">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-brand-soft text-link">
              <Icon aria-hidden className="h-5 w-5" />
            </span>
            <span>
              <span className="block font-semibold">{title}</span>
              <span className="block text-sm text-zinc-500">{text}</span>
            </span>
          </li>
        ))}
      </ul>

      <section id="boutiques" className="flex scroll-mt-24 flex-col gap-5">
        <div>
          <h2 className="text-3xl font-bold">Boutiques ouvertes</h2>
          <p className="text-zinc-500">Choisissez, commandez, c’est livré.</p>
        </div>
        <Suspense fallback={<ShopListSkeleton />}>
          <ShopList />
        </Suspense>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <Link href="/signup?as=boutique" className="card flex items-center gap-4 p-6 transition hover:-translate-y-0.5 hover:shadow-[var(--shadow-lift)]">
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white">
            <Store aria-hidden className="h-6 w-6" />
          </span>
          <span>
            <span className="block font-display text-lg font-bold">Vous êtes commerçant ?</span>
            <span className="block text-sm text-zinc-500">Ouvrez votre boutique en ligne gratuitement.</span>
          </span>
        </Link>
        <Link href="/signup?as=livreur" className="card flex items-center gap-4 p-6 transition hover:-translate-y-0.5 hover:shadow-[var(--shadow-lift)]">
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-orange-500 to-rose-600 text-white">
            <Bike aria-hidden className="h-6 w-6" />
          </span>
          <span>
            <span className="block font-display text-lg font-bold">Envie de livrer ?</span>
            <span className="block text-sm text-zinc-500">Gagnez de l’argent à votre rythme, près de chez vous.</span>
          </span>
        </Link>
      </section>
    </main>
  )
}
