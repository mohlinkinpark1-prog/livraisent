'use client'

import { ChevronRight, Smartphone } from 'lucide-react'
import { useLocale, useT } from '@/components/i18n/LocaleProvider'
import { useNativeApp } from '@/lib/native/app'

/** Lien vers la page d'installation (étapes et fichier) ; caché dans l'application elle-même. */
export function AndroidAppLink() {
  const t = useT()
  const locale = useLocale()
  if (useNativeApp()) return null
  return (
    // <a> et non <Link> : /decouvrir est une page statique hors de l'app
    <a
      href={`${locale === 'ar' ? '/decouvrir/ar' : '/decouvrir'}#application`}
      className="card flex w-full items-center gap-4 px-4 py-3 transition hover:shadow-lift"
    >
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-brand-soft text-link">
        <Smartphone aria-hidden className="h-5 w-5" />
      </span>
      <span className="flex-1">
        <span className="block font-semibold">{t('Application Android')}</span>
        <span className="block text-sm text-zinc-500">{t('À télécharger et installer sur votre téléphone')}</span>
      </span>
      <ChevronRight aria-hidden className="h-5 w-5 shrink-0 text-zinc-500 rtl:rotate-180" />
    </a>
  )
}
