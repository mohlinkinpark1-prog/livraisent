import type { SupabaseClient } from '@supabase/supabase-js'
import { HEARTBEAT_MS, sendHeartbeat } from '@/lib/geo/heartbeat'
import type { PositionSource } from '@/lib/geo/position-sender'
import { createBrowserClient } from '@/lib/supabase/client'

type Options = { source: PositionSource; onError?: (e: string) => void; onFix?: () => void; supabase?: SupabaseClient }

let running: { driverId: string; stop: () => void } | null = null
let listeners: Pick<Options, 'onError' | 'onFix'> = {}

/**
 * App Android : tant que le livreur est en ligne, envoie sa position toutes les
 * 30 s, y compris écran éteint. Contrairement au navigateur, le suivi continue
 * quand il change de page ; il s'arrête hors ligne ou à la déconnexion.
 */
export function startNativeHeartbeat(driverId: string, opts: Options): void {
  listeners = { onError: opts.onError, onFix: opts.onFix }
  if (running?.driverId === driverId) return
  stopNativeHeartbeat()

  const supabase = opts.supabase ?? createBrowserClient()
  let lastSent = -Infinity

  const stopWatch = opts.source.watch(
    async (fix) => {
      listeners.onFix?.()
      if (Date.now() - lastSent < HEARTBEAT_MS) return
      lastSent = Date.now()
      const { data, error } = await supabase.auth.getSession()
      // Déconnecté, ou un autre compte sur ce téléphone : on arrête de le suivre
      if (!error && data.session?.user.id !== driverId) {
        if (running === me) stopNativeHeartbeat()
        return
      }
      await sendHeartbeat(supabase, driverId, fix)
    },
    (e) => listeners.onError?.(e),
  )
  const me = { driverId, stop: stopWatch }
  running = me
}

export function stopNativeHeartbeat(): void {
  running?.stop()
  running = null
}
