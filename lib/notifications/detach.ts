const WAIT_MS = 1500

/** Retire cet appareil des notifications du compte connecté ; n'empêche jamais la déconnexion. */
export async function detachDevice(): Promise<void> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return
  try {
    const signal = AbortSignal.timeout(WAIT_MS)
    const reg = await navigator.serviceWorker.getRegistration()
    const sub = await reg?.pushManager?.getSubscription()
    if (!sub) return
    await fetch('/api/push/subscribe', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint: sub.endpoint }),
      signal,
    })
  } catch {
    // hors ligne ou trop lent : tant pis
  }
}
