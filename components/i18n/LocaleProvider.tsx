'use client'

import { createContext, useContext, useMemo } from 'react'
import { DEFAULT_LOCALE, translator, type Locale, type T } from '@/lib/i18n/core'

const LocaleContext = createContext<Locale>(DEFAULT_LOCALE)

/** Donne la langue aux composants client (choisie côté serveur, dans le cookie). */
export function LocaleProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>
}

export function useLocale(): Locale {
  return useContext(LocaleContext)
}

/** Fonction de traduction pour un composant client. */
export function useT(): T {
  const locale = useLocale()
  return useMemo(() => translator(locale), [locale])
}
