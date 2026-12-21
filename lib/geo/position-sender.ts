import type { SupabaseClient } from '@supabase/supabase-js'
import { createBrowserClient } from '@/lib/supabase/client'
import { accuracyToStore } from '@/lib/geo/accuracy'
import type { LatLng } from '@/lib/types'

/** Position avec sa précision en mètres (absente si inconnue). */
export type Fix = LatLng & { accuracy?: number }

/**
 * Source de positions : dans le navigateur, watchPosition ; dans l'app
 * Android (tâche 18), le plugin de géolocalisation en arrière-plan.
 */
export type PositionSource = {
  watch(cb: (p: Fix) => void, onError: (e: string) => void): () => void
}

type QueuedPosition = Fix & { at: string }

export const SEND_EVERY_MS = 5_000
const MAX_QUEUE = 200

export function queueKey(orderId: string): string {
  return `livraisent.posqueue.${orderId}`
}

export function browserPositionSource(): PositionSource {
  return {
    watch(cb, onError) {
      if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
        onError('Localisation indisponible sur cet appareil')
        return () => {}
      }
      const id = navigator.geolocation.watchPosition(
        (pos) => cb({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy }),
        (err) =>
          onError(
            err.code === err.PERMISSION_DENIED
              ? 'Localisation refusée : autorisez-la dans votre navigateur'
              : 'Position introuvable pour le moment',
          ),
        { enableHighAccuracy: true, maximumAge: 5_000, timeout: 20_000 },
      )
      return () => navigator.geolocation.clearWatch(id)
    },
  }
}

function readQueue(orderId: string): QueuedPosition[] {
  try {
    const raw = localStorage.getItem(queueKey(orderId))
    return raw ? (JSON.parse(raw) as QueuedPosition[]) : []
  } catch {
    return []
  }
}

function writeQueue(orderId: string, queue: QueuedPosition[]) {
  try {
    if (queue.length === 0) localStorage.removeItem(queueKey(orderId))
    else localStorage.setItem(queueKey(orderId), JSON.stringify(queue.slice(-MAX_QUEUE)))
  } catch {
    // stockage plein ou interdit : on perd ces positions, la suivante partira
  }
}

/**
 * Pendant une course : envoie la position du livreur (au plus toutes les 5 s)
 * dans order_tracking. Hors connexion ou en cas d'échec, les positions sont
 * gardées dans localStorage et renvoyées dans l'ordre au retour du réseau.
 * Retourne stop().
 */
export function startPositionSender(
  orderId: string,
  driverId: string,
  opts: { source?: PositionSource; supabase?: SupabaseClient; onError?: (e: string) => void; onSent?: (p: Fix) => void } = {},
): () => void {
  const source = opts.source ?? browserPositionSource()
  let supabase = opts.supabase
  let lastAccepted = -Infinity
  let flushing = false
  let stopped = false

  const send = async (p: QueuedPosition): Promise<boolean> => {
    supabase ??= createBrowserClient()
    try {
      const { error } = await supabase
        .from('order_tracking')
        .upsert(
          {
            order_id: orderId,
            driver_id: driverId,
            lat: p.lat,
            lng: p.lng,
            accuracy_m: accuracyToStore(p.accuracy),
            updated_at: p.at,
          },
          { onConflict: 'order_id' },
        )
      return !error
    } catch {
      return false
    }
  }

  const flush = async () => {
    if (flushing || stopped) return
    flushing = true
    try {
      let queue = readQueue(orderId)
      while (queue.length > 0 && !stopped) {
        if (!(await send(queue[0]))) break
        queue = queue.slice(1)
        writeQueue(orderId, queue)
      }
    } finally {
      flushing = false
    }
  }

  const onPosition = async (p: Fix) => {
    const now = Date.now()
    if (now - lastAccepted < SEND_EVERY_MS) return
    lastAccepted = now
    const item: QueuedPosition = { lat: p.lat, lng: p.lng, accuracy: p.accuracy, at: new Date(now).toISOString() }

    const pending = readQueue(orderId)
    if (!navigator.onLine || pending.length > 0) {
      // hors ligne, ou des positions plus anciennes attendent : garder l'ordre
      writeQueue(orderId, [...pending, item])
      if (navigator.onLine) void flush()
      return
    }
    if (await send(item)) opts.onSent?.(p)
    else writeQueue(orderId, [...readQueue(orderId), item])
  }

  const onOnline = () => void flush()
  window.addEventListener('online', onOnline)
  const stopWatch = source.watch((p) => void onPosition(p), (e) => opts.onError?.(e))

  return () => {
    stopped = true
    stopWatch()
    window.removeEventListener('online', onOnline)
  }
}
