import Link from 'next/link'
import { getT, pageTitle } from '@/lib/i18n/server'

export const generateMetadata = pageTitle('Page introuvable')

export default async function NotFound() {
  const t = await getT()
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-4 text-center">
      <h1 className="text-xl font-semibold">{t('Page introuvable')}</h1>
      <p className="text-zinc-600 dark:text-zinc-400">{t('Cette page n’existe pas ou n’est plus disponible.')}</p>
      <Link href="/" className="btn-primary">
        {t('Retour à l’accueil')}
      </Link>
    </main>
  )
}
