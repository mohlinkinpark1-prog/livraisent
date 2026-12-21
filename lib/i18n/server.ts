import 'server-only'
import { cookies } from 'next/headers'
import { DEFAULT_LOCALE, isLocale, LOCALE_COOKIE, translator, type Locale, type T } from './core'

/** Langue choisie (cookie), français par défaut. À lire sous un <Suspense>. */
export async function getLocale(): Promise<Locale> {
  const value = (await cookies()).get(LOCALE_COOKIE)?.value
  return isLocale(value) ? value : DEFAULT_LOCALE
}

/** Fonction de traduction pour un composant serveur. */
export async function getT(): Promise<T> {
  return translator(await getLocale())
}
