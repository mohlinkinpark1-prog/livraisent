import { AR, AR_PATTERNS } from './ar'

/** Langues de l'app : français (par défaut) et arabe (de droite à gauche). */
export const LOCALES = ['fr', 'ar'] as const
export type Locale = (typeof LOCALES)[number]
export const DEFAULT_LOCALE: Locale = 'fr'
/** Cookie qui garde le choix de langue (lu par le serveur et par le script d'avant affichage). */
export const LOCALE_COOKIE = 'lang'

export function isLocale(value: unknown): value is Locale {
  return value === 'fr' || value === 'ar'
}

export function dirOf(locale: Locale): 'ltr' | 'rtl' {
  return locale === 'ar' ? 'rtl' : 'ltr'
}

export type Vars = Record<string, string | number>
export type T = (fr: string, vars?: Vars) => string

function fromPattern(fr: string): string {
  const found = AR_PATTERNS.find(([re]) => re.test(fr))
  return found ? fr.replace(found[0], found[1]) : fr
}

/**
 * Traduit un texte écrit en français. Le texte français sert de clé : s'il
 * manque une traduction, le français s'affiche. « {n} » est remplacé par vars.n.
 */
export function translate(locale: Locale, fr: string, vars?: Vars): string {
  const text = locale === 'ar' ? (AR[fr] ?? fromPattern(fr)) : fr
  if (!vars) return text
  return text.replace(/\{(\w+)\}/g, (m: string, k: string) => (k in vars ? String(vars[k]) : m))
}

export function translator(locale: Locale): T {
  return (fr, vars) => translate(locale, fr, vars)
}

/** Format des dates : français ou arabe (chiffres latins, comme en Algérie). */
/** Dates et heures : chiffres latins et horloge 24 h (fr-DZ seul donne « 7:22 PM »). */
export const FR_DATE_LOCALE = 'fr-DZ-u-hc-h23'

export function dateLocale(locale: Locale): string {
  return locale === 'ar' ? 'ar-DZ-u-nu-latn-hc-h23' : FR_DATE_LOCALE
}
