import type { Metadata } from 'next'
import Link from 'next/link'
import { Suspense } from 'react'
import { HandleWhatsappButton } from '@/components/admin/HandleWhatsappButton'
import { ReplyWhatsapp } from '@/components/admin/ReplyWhatsapp'
import { primaryButton, secondaryButton } from '@/components/shop/boutique-ui'
import { RefreshButton } from '@/components/shop/RefreshButton'
import { requireRole } from '@/lib/auth/require-role'
import CONTACT from '@/lib/contact.json'
import { FR_DATE_LOCALE } from '@/lib/i18n/core'
import { getWhatsappThreads } from '@/lib/queries/admin'
import { createServerSupabase } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Messages · Wassalli' }

type Search = { vue?: string | string[] }

const when = (iso: string) => new Date(iso).toLocaleString(FR_DATE_LOCALE, { dateStyle: 'short', timeStyle: 'short', timeZone: 'Africa/Algiers' })
/** 213555667788 → 0555667788 ; un numéro étranger garde son indicatif. */
const local = (phone: string) => (/^213\d{9}$/.test(phone) ? `0${phone.slice(3)}` : `+${phone}`)

async function Threads({ searchParams }: { searchParams: Promise<Search> }) {
  await requireRole('admin', '/admin/messages')
  const handled = (await searchParams).vue === 'traites'
  const threads = await getWhatsappThreads(await createServerSupabase(), handled)

  return (
    <>
      <nav aria-label="Messages à afficher" className="flex gap-2 text-sm">
        <Link href="/admin/messages" aria-current={handled ? undefined : 'page'} className={handled ? secondaryButton : primaryButton}>
          À traiter
        </Link>
        <Link href="/admin/messages?vue=traites" aria-current={handled ? 'page' : undefined} className={handled ? primaryButton : secondaryButton}>
          Traités
        </Link>
      </nav>
      {threads.length === 0 ? (
        <p className="text-zinc-500">{handled ? 'Aucun message traité.' : 'Aucun message en attente.'}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {threads.map((t) => (
            <li key={t.phone ?? t.messages[0].id} className="card flex flex-col gap-3 p-4 text-sm">
              <h2 className="font-medium">
                <bdi>{t.name ?? 'Sans nom'}</bdi> <span className="font-normal text-zinc-500">{t.phone ? local(t.phone) : 'numéro caché'}</span>
              </h2>
              <ul className="flex flex-col gap-2">
                {t.messages.map((m) => (
                  <li key={m.id}>
                    {m.outgoing && <p className="text-xs font-medium text-link">Votre réponse</p>}
                    <p dir="auto" className="whitespace-pre-wrap break-words">
                      {m.body}
                    </p>
                    <time dateTime={m.sent_at} className="text-xs text-zinc-500">
                      {when(m.sent_at)}
                    </time>
                  </li>
                ))}
              </ul>
              {t.canReply ? (
                <ReplyWhatsapp ids={t.messages.map((m) => m.id)} name={t.name ?? 'cette personne'} />
              ) : (
                <p className="text-zinc-500">Plus de 24 h depuis son message : WhatsApp ne permet plus de répondre d’ici.</p>
              )}
              <div className="flex flex-wrap gap-2">
                {t.phone && (
                  <a href={`tel:+${t.phone}`} className={secondaryButton}>
                    Appeler
                  </a>
                )}
                {!handled && <HandleWhatsappButton ids={t.messages.map((m) => m.id)} />}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

export default function MessagesPage({ searchParams }: { searchParams: Promise<Search> }) {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-3xl font-bold">Messages</h1>
        <RefreshButton />
      </header>
      <p className="text-sm text-zinc-500">
        Messages WhatsApp reçus sur le {CONTACT.affichage}. Vos réponses partent de ce numéro, dans les 24 heures après le message du client. Tout est effacé après
        90 jours.
      </p>
      <Suspense fallback={<p className="text-zinc-500">Chargement…</p>}>
        <Threads searchParams={searchParams} />
      </Suspense>
    </main>
  )
}
