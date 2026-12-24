import type { Metadata } from 'next'
import { ChevronRight } from 'lucide-react'
import Link from 'next/link'
import { Suspense } from 'react'
import { inputClass, primaryButton } from '@/components/shop/boutique-ui'
import { requireRole } from '@/lib/auth/require-role'
import { ROLE_NAMES } from '@/lib/auth/roles'
import { FR_DATE_LOCALE } from '@/lib/i18n/core'
import { ACCOUNTS_PER_PAGE, searchAccounts } from '@/lib/queries/admin'
import { createServerSupabase } from '@/lib/supabase/server'
import type { Role } from '@/lib/types'

export const metadata: Metadata = { title: 'Comptes · Wassalli' }

type Search = { q?: string | string[]; role?: string | string[]; page?: string | string[] }
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? ''

async function Accounts({ searchParams }: { searchParams: Promise<Search> }) {
  await requireRole('admin', '/admin/comptes')
  const params = await searchParams
  const search = one(params.q).trim().slice(0, 80)
  const wanted = one(params.role)
  const role = wanted in ROLE_NAMES ? (wanted as Role) : null
  const page = Math.min(1000, Math.max(1, Math.trunc(Number(one(params.page))) || 1))
  const { accounts, total } = await searchAccounts(await createServerSupabase(), { search, role, page })
  const href = (p: number) => `/admin/comptes?${new URLSearchParams({ ...(search && { q: search }), ...(role && { role }), page: String(p) })}`

  return (
    <>
      <form action="/admin/comptes" className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-end">
        <label className="flex flex-1 flex-col gap-1 text-sm">
          Nom, téléphone, e-mail ou boutique
          <input type="search" name="q" defaultValue={search} maxLength={80} className={inputClass} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Type
          <select name="role" defaultValue={role ?? ''} className={inputClass}>
            <option value="">Tous</option>
            {Object.entries(ROLE_NAMES).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className={`${primaryButton} min-h-11`}>
          Chercher
        </button>
      </form>

      {accounts.length === 0 ? (
        <p className="text-zinc-500">Aucun compte trouvé.</p>
      ) : (
        <>
          <p className="text-sm text-zinc-500">
            {total} compte{total > 1 && 's'}
          </p>
          <ul className="card divide-y divide-zinc-200 dark:divide-zinc-800">
            {accounts.map((a) => (
              <li key={a.id}>
                <Link href={`/admin/comptes/${a.id}`} className="flex items-center justify-between gap-3 p-4 text-sm hover:bg-brand-soft/50">
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="font-medium">
                      <bdi>{a.full_name || 'Sans nom'}</bdi> <span className="font-normal text-zinc-500">({a.is_guest ? 'Invité' : ROLE_NAMES[a.role]})</span>
                      {!a.is_active && <span className="ml-2 rounded-full bg-zinc-200 px-2 py-0.5 text-xs text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">bloqué</span>}
                    </span>
                    <span className="break-words text-zinc-600 dark:text-zinc-400">
                      {a.phone ?? 'sans téléphone'}
                      {a.email && ` · ${a.email}`}
                    </span>
                    <span className="text-zinc-500">
                      inscrit le {new Date(a.created_at).toLocaleDateString(FR_DATE_LOCALE, { timeZone: 'Africa/Algiers' })} · {a.orders_count} commande
                      {a.orders_count > 1 && 's'}
                    </span>
                  </span>
                  <ChevronRight aria-hidden className="h-5 w-5 shrink-0 text-zinc-500" />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      <nav aria-label="Pages" className="flex justify-between text-sm">
        {page > 1 ? <Link href={href(page - 1)} className="btn-ghost">Précédents</Link> : <span />}
        {page * ACCOUNTS_PER_PAGE < total && <Link href={href(page + 1)} className="btn-ghost">Suivants</Link>}
      </nav>
    </>
  )
}

export default function AccountsPage({ searchParams }: { searchParams: Promise<Search> }) {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6">
      <h1 className="text-3xl leading-tight font-bold text-balance">Comptes</h1>
      <Suspense fallback={<p className="text-zinc-500">Chargement…</p>}>
        <Accounts searchParams={searchParams} />
      </Suspense>
    </main>
  )
}
