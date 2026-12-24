import type { Metadata } from 'next'
import { MessageCircle } from 'lucide-react'
import Link from 'next/link'
import { Suspense } from 'react'
import { getT } from '@/lib/i18n/server'
import { wassalliUrl } from '@/lib/whatsapp'

export const metadata: Metadata = { title: 'Mot de passe oublié · Wassalli' }

async function Content() {
  const t = await getT()
  return (
    <section className="card flex w-full max-w-md flex-col gap-4 p-5 sm:p-6">
      <h1 className="text-3xl font-bold">{t('Mot de passe oublié')}</h1>
      <p>{t('Envoyez-nous ce message depuis le numéro WhatsApp de votre compte. Vous recevrez aussitôt un lien pour choisir un nouveau mot de passe.')}</p>
      <a href={wassalliUrl(t('J’ai oublié mon mot de passe'))} target="_blank" rel="noopener" className="btn-primary">
        <MessageCircle aria-hidden className="h-6 w-6" />
        {t('Recevoir le lien sur WhatsApp')}
      </a>
      <p className="text-sm text-zinc-500">{t('Si WhatsApp vous propose de partager votre numéro, acceptez. Pas de numéro dans votre compte ? Expliquez-le dans le message, nous vous aiderons.')}</p>
      <Link href="/login" className="text-center text-sm text-link underline">
        {t('Retour à la connexion')}
      </Link>
    </section>
  )
}

export default function Page() {
  return (
    <main className="flex flex-1 items-start justify-center px-4 pt-6 pb-4 sm:pt-12">
      <Suspense>
        <Content />
      </Suspense>
    </main>
  )
}
