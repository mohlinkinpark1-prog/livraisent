'use client'

import type { RealtimeChannel } from '@supabase/supabase-js'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { isNativeApp } from '@/lib/native/app'
import { onResumeOrEvery } from '@/lib/live/catch-up'
import { createBrowserClient } from '@/lib/supabase/client'
import { authRealtime } from '@/lib/supabase/realtime'
import { notifyInBackground, prepareNotifications } from '@/lib/native/notifications'
import type { Role } from '@/lib/types'
import { useT } from '@/components/i18n/LocaleProvider'

type Toast = { title: string; href: string }
type OrderRow = { status?: string; driver_id?: string | null }

/** Ce qui mérite une alerte à l'écran, selon le rôle. Fonction pure (testée). */
export function alertFor(role: Role, event: 'INSERT' | 'UPDATE' | 'DELETE', row: OrderRow, old: OrderRow = {}): Toast | null {
  if (role === 'boutique' && event === 'INSERT') return { title: 'Nouvelle commande à accepter', href: '/boutique/orders' }
  if (role === 'livreur' && row.status === 'ready' && !row.driver_id && old.status !== 'ready') {
    return { title: 'Nouvelle course disponible', href: '/livreur/offers' }
  }
  return null
}

/** Rechargement de secours : rapproché tant que le direct est coupé. */
const REFRESH_LIVE_MS = 60_000
const REFRESH_OFFLINE_MS = 20_000

function beep() {
  try {
    const ctx = new AudioContext()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.frequency.value = 880
    gain.gain.setValueAtTime(0.15, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4)
    osc.connect(gain).connect(ctx.destination)
    osc.onended = () => void ctx.close() // les navigateurs en limitent le nombre ouvert
    osc.start()
    osc.stop(ctx.currentTime + 0.4)
  } catch {
    // son bloqué tant qu'on n'a pas touché la page : pas grave
  }
}

/**
 * Garde chaque page à jour en direct (commandes visibles selon la RLS de la
 * personne connectée) et affiche une alerte quand quelque chose l'attend.
 */
export function RoleLive({ role }: { role: Role }) {
  const t = useT()
  const router = useRouter()
  const [connected, setConnected] = useState(false)
  const [toast, setToast] = useState<Toast | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    const supabase = createBrowserClient()
    let channel: RealtimeChannel | null = null
    let cancelled = false
    let joined = false
    const refresh = () => {
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => router.refresh(), 800)
    }

    void authRealtime(supabase).then(() => {
      if (cancelled) return
      channel = supabase
        .channel(`live:${role}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, (payload) => {
          const alert = alertFor(role, payload.eventType, payload.new as OrderRow, payload.old as OrderRow)
          if (alert) {
            setToast(alert)
            beep()
            if (isNativeApp()) void notifyInBackground(t(alert.title), alert.href)
            else if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
              new Notification(t(alert.title), { tag: alert.href })
            }
          }
          refresh()
        })
        .subscribe((status) => {
          setConnected(status === 'SUBSCRIBED')
          if (status !== 'SUBSCRIBED') return
          // Reconnexion : des changements ont pu passer pendant la coupure
          if (joined) refresh()
          joined = true
        })
    })

    return () => {
      cancelled = true
      if (timer.current) clearTimeout(timer.current)
      if (channel) void supabase.removeChannel(channel)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- t ne sert qu'au texte de la notification
  }, [role, router])

  useEffect(
    () => onResumeOrEvery(() => router.refresh(), connected ? REFRESH_LIVE_MS : REFRESH_OFFLINE_MS),
    [router, connected],
  )

  // App Android : alertes du téléphone pour ceux qui attendent des commandes
  useEffect(() => {
    if (!isNativeApp() || (role !== 'livreur' && role !== 'boutique')) return
    return prepareNotifications((href) => router.push(href))
  }, [role, router])

  useEffect(() => {
    if (!toast) return
    const hide = setTimeout(() => setToast(null), 12_000)
    return () => clearTimeout(hide)
  }, [toast])

  return (
    <>
      <span
        role="status"
        title={connected ? t('Mises à jour en direct') : t('Connexion au direct…')}
        className="inline-flex items-center gap-1.5 text-xs opacity-80"
      >
        <span aria-hidden className={`h-2 w-2 rounded-full ${connected ? 'animate-pulse bg-emerald-500' : 'bg-zinc-300'}`} />
        <span className="sr-only sm:not-sr-only">{connected ? t('En direct') : t('Connexion…')}</span>
      </span>
      {toast && (
        <div className="fixed inset-x-4 bottom-24 z-50 mx-auto max-w-md lg:bottom-6" aria-live="assertive">
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-zinc-900 px-4 py-3 text-white shadow-2xl ring-1 ring-white/10">
            <span className="font-medium">{t(toast.title)}</span>
            <div className="flex items-center gap-2">
              <Link
                href={toast.href}
                onClick={() => setToast(null)}
                className="min-h-11 content-center rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg"
              >
                {t('Voir')}
              </Link>
              <button type="button" onClick={() => setToast(null)} aria-label={t('Fermer')} className="min-h-11 min-w-11 rounded-xl hover:bg-white/10">
                ✕
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
