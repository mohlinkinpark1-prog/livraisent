import type { Metadata } from 'next'
import { Suspense } from 'react'
import { PromoForm, PromoToggle } from '@/components/admin/PromoActions'
import { BackLink } from '@/components/layout/BackLink'
import { requireRole } from '@/lib/auth/require-role'
import { FR_DATE_LOCALE } from '@/lib/i18n/core'
import { formatDzd } from '@/lib/money'
import { getPromos, type AdminPromo } from '@/lib/queries/promos'
import { getReferralStats } from '@/lib/queries/referral'
import { createServerSupabase } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Codes promo · Wassalli' }

function status(p: AdminPromo, now: number): string {
  if (!p.is_active) return 'arrêté'
  if (p.expires_at && Date.parse(p.expires_at) <= now) return 'expiré'
  return p.uses >= p.max_uses ? 'épuisé' : 'en cours'
}

async function Promos() {
  await requireRole('admin', '/admin/promos')
  const supabase = await createServerSupabase() // appelle io() : l'heure ci-dessous est lue à la requête
  const [promos, referral] = await Promise.all([getPromos(supabase), getReferralStats(supabase)])
  const now = new Date().getTime()
  const day = (iso: string) => new Date(iso).toLocaleDateString(FR_DATE_LOCALE, { dateStyle: 'medium', timeZone: 'Africa/Algiers' })
  return (
    <>
      <p className="card p-4 text-sm">
        Parrainage : {referral.friends} amis ont commandé · {formatDzd(Number(referral.given_dzd))} de réductions livrées
      </p>
      <PromoForm />
      {promos.length === 0 ? (
        <p className="text-zinc-500">Aucun code promo.</p>
      ) : (
        <ul className="card divide-y divide-zinc-200 dark:divide-zinc-800">
          {promos.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
              <div>
                <p className="font-semibold">
                  {p.code} <span className="font-normal text-zinc-500">({status(p, now)})</span>
                </p>
                <p>
                  {formatDzd(p.discount_dzd)} de réduction{p.first_order_only && ', première commande'}
                  {p.expires_at && `, jusqu’au ${day(p.expires_at)}`}
                </p>
                <p className="text-zinc-500">
                  Utilisé {p.uses} fois sur {p.max_uses} · {formatDzd(Number(p.given_dzd))} de réductions livrées
                </p>
              </div>
              <PromoToggle id={p.id} active={p.is_active} />
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

export default function PromosPage() {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6">
      <BackLink href="/admin" label="Administration" />
      <h1 className="text-3xl leading-tight font-bold text-balance">Codes promo</h1>
      <p className="text-sm text-zinc-500">
        Le client paie moins cher la livraison. Le livreur reçoit la différence en points quand la commande est livrée. Un code sert une fois par numéro de téléphone.
      </p>
      <Suspense fallback={<p className="text-zinc-500">Chargement…</p>}>
        <Promos />
      </Suspense>
    </main>
  )
}
