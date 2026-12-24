import type { Metadata } from 'next'
import Link from 'next/link'
import { Suspense } from 'react'
import { BackLink } from '@/components/layout/BackLink'
import { secondaryButton } from '@/components/shop/boutique-ui'
import { describeLog } from '@/lib/admin/journal'
import { requireRole } from '@/lib/auth/require-role'
import { FR_DATE_LOCALE } from '@/lib/i18n/core'
import { getAdminLog } from '@/lib/queries/journal'
import { createServerSupabase } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Journal · Wassalli' }

type Search = { page?: string | string[] }

const when = (iso: string) => new Date(iso).toLocaleString(FR_DATE_LOCALE, { dateStyle: 'short', timeStyle: 'short', timeZone: 'Africa/Algiers' })

async function Journal({ searchParams }: { searchParams: Promise<Search> }) {
  await requireRole('admin', '/admin/journal')
  const page = Math.min(10_000, Math.max(1, Math.trunc(Number((await searchParams).page)) || 1))
  const { entries, more } = await getAdminLog(await createServerSupabase(), page)

  return (
    <>
      {entries.length === 0 ? (
        <p className="text-zinc-500">Aucun changement noté.</p>
      ) : (
        <ul className="card divide-y divide-zinc-200 dark:divide-zinc-800">
          {entries.map((e) => {
            const { title, details } = describeLog(e)
            return (
              <li key={e.id} className="flex flex-col gap-1 p-4 text-sm">
                <p className="font-medium">
                  {e.account_id && e.label ? (
                    <Link href={`/admin/comptes/${e.account_id}`} className="text-link underline">
                      <bdi>{title}</bdi>
                    </Link>
                  ) : (
                    <bdi>{title}</bdi>
                  )}
                </p>
                {details.map((d) => (
                  <p key={d} className="break-words text-zinc-600 dark:text-zinc-400">
                    <bdi>{d}</bdi>
                  </p>
                ))}
                <p className="text-zinc-500">
                  {when(e.created_at)} · par <bdi>{e.admin?.full_name || 'un admin'}</bdi>
                </p>
              </li>
            )
          })}
        </ul>
      )}
      <nav aria-label="Pages" className="flex justify-between gap-2">
        {page > 1 ? (
          <Link href={`/admin/journal?page=${page - 1}`} className={secondaryButton}>
            Plus récents
          </Link>
        ) : (
          <span />
        )}
        {more && (
          <Link href={`/admin/journal?page=${page + 1}`} className={secondaryButton}>
            Plus anciens
          </Link>
        )}
      </nav>
    </>
  )
}

export default function JournalPage({ searchParams }: { searchParams: Promise<Search> }) {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6">
      <BackLink href="/admin" label="Administration" />
      <h1 className="text-3xl leading-tight font-bold text-balance">Journal</h1>
      <p className="text-sm text-zinc-500">Tout ce que les admins ont changé, avec l’heure et l’auteur. Personne ne peut modifier ce journal.</p>
      <Suspense fallback={<p className="text-zinc-500">Chargement…</p>}>
        <Journal searchParams={searchParams} />
      </Suspense>
    </main>
  )
}
