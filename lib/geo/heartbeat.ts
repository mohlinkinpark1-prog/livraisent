import type { SupabaseClient } from '@supabase/supabase-js'
import { accuracyToStore } from '@/lib/geo/accuracy'
import { createBrowserClient } from '@/lib/supabase/client'

export const HEARTBEAT_MS = 30_000

type Deps = {
  supabase?: SupabaseClient
  geolocation?: Geolocation
  /** Envoie aussi une position tout de suite (au passage en ligne). */
  immediate?: boolean
}

/**
 * Tant que le livreur est en ligne, envoie sa position toutes les 30 s
 * (driver_profiles.current_lat/lng/accuracy_m/last_seen_at, RLS : sa propre ligne).
 * Une position impossible à lire ou un envoi raté ne coupe pas le heartbeat :
 * le livreur reste en ligne et on réessaie au tick suivant.
 * Retourne stop().
 */
export function startHeartbeat(driverId: string, deps: Deps = {}): () => void {
  const geolocation = deps.geolocation ?? (typeof navigator !== 'undefined' ? navigator.geolocation : undefined)
  let supabase = deps.supabase
  let stopped = false

  const tick = () => {
    if (stopped || !geolocation) return
    geolocation.getCurrentPosition(
      async (pos) => {
        if (stopped) return
        supabase ??= createBrowserClient()
        try {
          await supabase
            .from('driver_profiles')
            .update({
              current_lat: pos.coords.latitude,
              current_lng: pos.coords.longitude,
              accuracy_m: accuracyToStore(pos.coords.accuracy),
              last_seen_at: new Date().toISOString(),
            })
            .eq('id', driverId)
        } catch {
          // réseau coupé : on réessaiera au prochain tick
        }
      },
      () => {
        // GPS refusé ou indisponible : le livreur reste en ligne
      },
      { enableHighAccuracy: true, maximumAge: 15_000, timeout: 20_000 },
    )
  }

  const timer = setInterval(tick, HEARTBEAT_MS)
  if (deps.immediate) setTimeout(tick, 0)

  return () => {
    stopped = true
    clearInterval(timer)
  }
}
