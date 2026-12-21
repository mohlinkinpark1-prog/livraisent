import { registerPlugin } from '@capacitor/core'
import { isNativeApp } from '@/lib/native/app'

// mobile/android/.../PrintPlugin.java
const NativePrint = registerPlugin<{ print(): Promise<void> }>('WassalliPrint')

/** Imprime la page affichée (window.print n'existe pas dans l'app Android). */
export function printPage(): void {
  if (isNativeApp()) void NativePrint.print().catch(() => {})
  else window.print()
}
