'use client'

import { useRouter } from 'next/navigation'
import { useTransition } from 'react'
import { setLocale } from '@/app/actions/locale'
import { dirOf } from '@/lib/i18n/core'
import { useLocale } from './LocaleProvider'

/** Bouton FR / عربي : change la langue et le sens de lecture. */
export function LanguageSwitch() {
  const locale = useLocale()
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const next = locale === 'ar' ? 'fr' : 'ar'
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          await setLocale(next)
          document.documentElement.lang = next
          document.documentElement.dir = dirOf(next)
          router.refresh()
        })
      }
      aria-label={next === 'ar' ? 'Passer en arabe' : 'التبديل إلى الفرنسية'}
      className="inline-flex min-h-11 min-w-11 justify-center items-center rounded-full px-2 text-sm font-bold text-link sm:px-3 transition hover:bg-black/5 dark:hover:bg-white/10"
      lang={next}
    >
      {next === 'ar' ? 'عربي' : 'FR'}
    </button>
  )
}
