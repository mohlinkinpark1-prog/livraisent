import type { CapacitorConfig } from '@capacitor/cli'

/**
 * Une seule application pour tous les rôles : elle ouvre l'app en ligne, qui
 * envoie chacun dans son espace après la connexion (client, boutique, livreur).
 * WASSALLI_APP_URL sert aux tests sur émulateur (serveur local).
 */
const url = process.env.WASSALLI_APP_URL || 'https://wassalli-dz.vercel.app'

const config: CapacitorConfig = {
  appId: 'dz.wassalli.app',
  appName: 'Wassalli',
  webDir: 'www',
  backgroundColor: '#e4e9f0',
  server: {
    url,
    cleartext: url.startsWith('http://'),
    errorPath: 'erreur.html',
  },
  android: {
    // Sans lui, les positions s'arrêtent après 5 min en arrière-plan
    // (voir le README de @capacitor-community/background-geolocation)
    useLegacyBridge: true,
    resolveServiceWorkerRequests: false,
  },
  plugins: {
    LocalNotifications: { smallIcon: 'ic_notification', iconColor: '#FF5A1F' },
    SystemBars: { insetsHandling: 'native', style: 'LIGHT' },
  },
}

export default config
