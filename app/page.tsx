import { Bike, ChevronRight, Heart, Package, Store, Tag, Trophy, type LucideIcon } from 'lucide-react'
import Link from 'next/link'
import { io } from 'next/cache'
import { Suspense, type ReactNode } from 'react'
import { RouteArt } from '@/components/layout/RouteArt'
import { AndroidAppLink } from '@/components/layout/AndroidAppLink'
import { Stars } from '@/components/ratings/Stars'
import { SearchForm } from '@/components/search/SearchForm'
import { CategoryIcon } from '@/components/shop/CategoryIcon'
import { ProductCard } from '@/components/shop/ProductCard'
import { ShopCard } from '@/components/shop/ShopCard'
import { getT } from '@/lib/i18n/server'
import { getFavoriteShops } from '@/lib/queries/favorites'
import { getDriverRanking } from '@/lib/queries/ranking'
import { getOpenShops, getPromotions } from '@/lib/queries/shops'
import { formatRating } from '@/lib/queries/user-cards'
import { SHOP_CATEGORIES } from '@/lib/shop/categories'
import { createServerSupabase } from '@/lib/supabase/server'

/** Titre de section : icône, titre, et un lien facultatif au bout de la ligne. */
function SectionTitle({ icon: Icon, title, action }: { icon: LucideIcon; title: string; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 text-xl font-bold">
        <Icon aria-hidden className="h-5 w-5 text-link" />
        {title}
      </h2>
      {action}
    </div>
  )
}

/** Grand bouton d'entrée : icône, titre et une ligne d'explication. */
function Entry({ href, icon: Icon, title, text }: { href: string; icon: LucideIcon; title: string; text: string }) {
  return (
    <Link href={href} className="card flex flex-col gap-3 p-4 transition hover:shadow-lift active:scale-[0.99] sm:p-5">
      <span className="grid h-12 w-12 place-items-center rounded-2xl bg-accent-soft text-accent-ink">
        <Icon aria-hidden className="h-6 w-6" />
      </span>
      <span>
        <span className="block text-lg leading-tight font-bold">{title}</span>
        <span className="block text-sm text-zinc-500">{text}</span>
      </span>
    </Link>
  )
}

type HomeProps = { searchParams: Promise<{ categorie?: string | string[] }> }

/** Les boutiques favorites de la personne connectée, fermées comprises. */
async function Favorites() {
  const supabase = await createServerSupabase() // appelle io() : l'heure ci-dessous est lue à la requête
  const { data } = await supabase.auth.getClaims()
  if (!data?.claims?.sub) return null
  const [t, shops] = await Promise.all([getT(), getFavoriteShops(supabase)])
  if (shops.length === 0) return null
  const now = new Date()
  return (
    <section className="flex flex-col gap-4">
      <SectionTitle icon={Heart} title={t('Vos boutiques favorites')} />
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {shops.map((shop) => (
          <li key={shop.id}>
            <ShopCard shop={shop} t={t} now={now} />
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Pastilles des types présents parmi les boutiques ouvertes, puis la liste filtrée. */
async function ShopList({ searchParams }: HomeProps) {
  const [shops, t, params] = await Promise.all([getOpenShops(), getT(), searchParams])
  await io()
  const now = new Date()
  if (shops.length === 0) {
    return <p className="card p-4 text-center text-zinc-500">{t('Aucune boutique ouverte pour le moment. Revenez un peu plus tard.')}</p>
  }
  const raw = Array.isArray(params.categorie) ? params.categorie[0] : params.categorie
  const present = SHOP_CATEGORIES.filter((c) => shops.some((s) => (s.category ?? 'autre') === c.slug))
  const active = present.some((c) => c.slug === raw) ? raw : null
  const visible = active ? shops.filter((s) => (s.category ?? 'autre') === active) : shops
  const chip = 'chip shrink-0 whitespace-nowrap'
  return (
    <>
      {present.length > 1 && (
        <nav aria-label={t('Types de boutiques')} className="-mx-4 overflow-x-auto px-4 py-0.5 [scrollbar-width:none] sm:mx-0 sm:px-0">
          <ul className="flex gap-2 sm:flex-wrap">
            <li>
              <Link href="/#boutiques" scroll={false} aria-current={active ? undefined : 'page'} className={chip}>
                <Store aria-hidden className="h-4 w-4" />
                {t('Toutes')}
              </Link>
            </li>
            {present.map((c) => (
              <li key={c.slug}>
                <Link href={`/?categorie=${c.slug}#boutiques`} scroll={false} aria-current={active === c.slug ? 'page' : undefined} className={chip}>
                  <CategoryIcon category={c.slug} className="h-4 w-4" />
                  {t(c.label)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {visible.map((shop) => (
          <li key={shop.id}>
            <ShopCard shop={shop} t={t} now={now} />
          </li>
        ))}
      </ul>
    </>
  )
}

function ShopListSkeleton({ label }: { label: string }) {
  return (
    <ul aria-label={label} className="grid gap-4 sm:grid-cols-2">
      {[0, 1].map((i) => (
        <li key={i} className="card h-24 animate-pulse" />
      ))}
    </ul>
  )
}

async function Promotions() {
  const t = await getT()
  await io() // l'heure ci-dessous est celle de la requête, pas du prérendu
  const now = new Date()
  const promos = await getPromotions(undefined, now)
  if (promos.length === 0) return null
  return (
    <section className="flex flex-col gap-4">
      <SectionTitle icon={Tag} title={t('Promotions')} />
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {promos.map((p) => (
          <li key={p.id}>
            <Link href={`/shops/${p.shop_id}`} className="block h-full">
              <ProductCard
                t={t}
                product={p}
                now={now}
                action={
                  <span className="flex items-center gap-0.5 text-sm font-semibold text-link">
                    <bdi>{p.shop?.name}</bdi>
                    <ChevronRight aria-hidden className="h-4 w-4 shrink-0 rtl:rotate-180" />
                  </span>
                }
              />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Les trois livreurs les mieux notés, pour les personnes connectées. */
async function TopDrivers() {
  const supabase = await createServerSupabase()
  const { data } = await supabase.auth.getClaims()
  if (!data?.claims?.sub) return null
  const [t, drivers] = await Promise.all([getT(), getDriverRanking(supabase, 3)])
  if (drivers.length === 0) return null
  return (
    <section className="flex flex-col gap-4">
      <SectionTitle
        icon={Trophy}
        title={t('Classement des livreurs')}
        action={
          <Link href="/classement" className="inline-flex min-h-11 items-center gap-0.5 text-sm font-semibold text-link hover:underline">
            {t('Voir tout')}
            <ChevronRight aria-hidden className="h-4 w-4 rtl:rotate-180" />
          </Link>
        }
      />
      <ol className="card divide-y divide-zinc-200 dark:divide-zinc-800">
        {drivers.map((d) => (
          <li key={d.id} className="flex items-center gap-3 px-4 py-3">
            <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full font-bold tabular-nums ${d.rank === 1 ? 'bg-brand text-brand-fg' : 'bg-brand-soft text-link'}`}>{d.rank}</span>
            <span className="flex-1 font-medium">
              <bdi>{d.first_name ?? t('Livreur')}</bdi> <span className="font-normal text-zinc-500">· {t(d.vehicle_type)}</span>
            </span>
            {d.rating_avg === null ? (
              <span className="text-sm text-zinc-500">{t('Pas encore noté')}</span>
            ) : (
              <Stars value={d.rating_avg} label={formatRating(d, t)} />
            )}
          </li>
        ))}
      </ol>
    </section>
  )
}

const JOIN = [
  { href: '/signup?as=boutique', icon: Store, title: 'Vous avez un commerce ?', text: 'Ouvrir ma boutique' },
  { href: '/signup?as=livreur', icon: Bike, title: 'Vous voulez livrer ?', text: 'Devenir livreur' },
]

export default async function Home({ searchParams }: HomeProps) {
  const t = await getT()
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-9 px-4 pt-4 pb-10 sm:pt-8">
      <section className="flex flex-col gap-5">
        <div className="panel flex flex-col gap-5 p-5 pt-6 sm:p-8">
          <RouteArt />
          <div className="pe-14 min-[375px]:pe-20">
            <h1 className="text-[1.625rem] min-[375px]:text-[2rem] leading-[1.15] font-extrabold text-balance sm:text-5xl">{t('Qu’est-ce qu’on vous livre ?')}</h1>
            <p className="mt-2 text-brand-muted">{t('Vous payez en espèces, à la livraison.')}</p>
          </div>
          <SearchForm t={t} />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Entry href="#boutiques" icon={Store} title={t('Commander')} text={t('Dans une boutique')} />
          <Entry href="/envoyer" icon={Package} title={t('Envoyer un colis')} text={t('D’une adresse à une autre')} />
        </div>
        <AndroidAppLink />
      </section>

      <Suspense fallback={null}>
        <Favorites />
      </Suspense>

      <section id="boutiques" className="flex scroll-mt-20 flex-col gap-4">
        <SectionTitle icon={Store} title={t('Boutiques ouvertes')} />
        <Suspense fallback={<ShopListSkeleton label={t('Chargement des boutiques')} />}>
          <ShopList searchParams={searchParams} />
        </Suspense>
      </section>

      <Suspense fallback={null}>
        <Promotions />
      </Suspense>

      <Suspense fallback={null}>
        <TopDrivers />
      </Suspense>

      <section aria-label={t('Travailler avec Wassalli')} className="card divide-y divide-zinc-200 dark:divide-zinc-800">
        {JOIN.map(({ href, icon: Icon, title, text }) => (
          <Link key={href} href={href} className="flex items-center gap-4 p-4 first:rounded-t-3xl last:rounded-b-3xl hover:bg-brand-soft/50">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-brand-soft text-link"><Icon aria-hidden className="h-5 w-5" /></span>
            <span className="flex-1">
              <span className="block text-sm text-zinc-500">{t(title)}</span>
              <span className="block font-semibold">{t(text)}</span>
            </span>
            <ChevronRight aria-hidden className="h-5 w-5 shrink-0 text-zinc-500 rtl:rotate-180" />
          </Link>
        ))}
      </section>
    </main>
  )
}
