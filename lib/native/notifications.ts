import { LocalNotifications } from '@capacitor/local-notifications'

const CHANNEL = 'commandes'
let nextId = 1

/**
 * App Android : demande l'autorisation, crée le canal sonore « Commandes » et
 * ouvre la bonne page quand on touche une alerte. Renvoie de quoi se désabonner.
 */
export function prepareNotifications(open: (href: string) => void): () => void {
  void LocalNotifications.requestPermissions()
    .then(() => LocalNotifications.createChannel({ id: CHANNEL, name: 'Commandes et courses', importance: 5, vibration: true }))
    .catch(() => {})
  const listener = LocalNotifications.addListener('localNotificationActionPerformed', ({ notification }) => {
    const href = (notification.extra as { href?: unknown } | undefined)?.href
    if (typeof href === 'string' && href.startsWith('/') && !href.startsWith('//')) open(href)
  })
  return () => void listener.then((l) => l.remove())
}

/** Alerte du téléphone quand l'app n'est pas à l'écran (à l'écran, le bandeau suffit). */
export async function notifyInBackground(title: string, href: string): Promise<void> {
  if (!document.hidden) return
  try {
    await LocalNotifications.schedule({
      notifications: [{ id: nextId++, title, body: 'Wassalli', channelId: CHANNEL, extra: { href } }],
    })
  } catch {
    // notifications refusées : le bandeau attendra le retour dans l'app
  }
}
