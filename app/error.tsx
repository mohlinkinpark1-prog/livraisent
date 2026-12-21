'use client'
import { useT } from '@/components/i18n/LocaleProvider'

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useT()
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-4 text-center">
      <h1 className="text-xl font-semibold">{t('Oups, un problème est survenu')}</h1>
      <p className="text-zinc-600 dark:text-zinc-400">{t('Vérifiez votre connexion internet puis réessayez.')}</p>
      <button
        type="button"
        onClick={reset}
        className="btn-primary"
      >
        {t('Réessayer')}
      </button>
    </main>
  )
}
