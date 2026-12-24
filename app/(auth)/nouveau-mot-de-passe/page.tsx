import { Suspense } from 'react'
import { NewPasswordForm } from '@/components/auth/NewPasswordForm'
import { pageTitle } from '@/lib/i18n/server'

export const generateMetadata = pageTitle('Nouveau mot de passe', { referrer: 'no-referrer', robots: { index: false } })

type Props = { searchParams: Promise<{ token?: string | string[] }> }

/** Le jeton n'est utilisé qu'à l'envoi : l'aperçu du lien par WhatsApp ne le consomme pas. */
async function Form({ searchParams }: Props) {
  const { token } = await searchParams
  return <NewPasswordForm token={typeof token === 'string' ? token : ''} />
}

export default function Page({ searchParams }: Props) {
  return (
    <main className="flex flex-1 items-start justify-center px-4 pt-6 pb-4 sm:pt-12">
      <Suspense>
        <Form searchParams={searchParams} />
      </Suspense>
    </main>
  )
}
