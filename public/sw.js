// Service worker Livraisent : affiche les notifications push et ouvre la
// bonne page au clic. Pas de cache hors ligne ici (voir la tâche PWA).

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { title: 'Livraisent', body: event.data ? event.data.text() : '' }
  }
  const title = data.title || 'Livraisent'
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || '',
      lang: 'fr',
      tag: data.url || undefined,
      renotify: Boolean(data.url),
      data: { url: data.url || '/' },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin)
  if (url.origin !== self.location.origin) return
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      for (const w of windows) {
        if (new URL(w.url).origin === url.origin && 'focus' in w) {
          w.navigate(url.href)
          return w.focus()
        }
      }
      return self.clients.openWindow(url.href)
    }),
  )
})
