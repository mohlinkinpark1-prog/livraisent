import type { Metadata } from 'next'
import { Suspense } from 'react'
import { AuthForm } from '@/components/auth/AuthForm'
import { GuestForm } from '@/components/auth/GuestForm'
import { AndroidAppLink } from '@/components/layout/AndroidAppLink'
import { safeNextPath } from '@/lib/auth/validation'
import { getT } from '@/lib/i18n/server'

export const metadata: Metadata = { title: 'Connexion · Wassalli' }

type Props = { searchParams: Promise<{ next?: string }> }

async function Form({ searchParams }: Props) {
  const t = await getT()
  const { next } = await searchParams
  const path = safeNextPath(next)
  // Au moment de commander, on peut aussi continuer sans compte
  if (!path.startsWith('/checkout')) {
    return (
      <div className="flex w-full max-w-md flex-col items-center gap-6">
        <AuthForm mode="login" next={path} />
        <AndroidAppLink />
      </div>
    )
  }
  return (
    <div className="flex w-full max-w-md flex-col items-center gap-4">
      <GuestForm next={path} />
      <p className="text-sm text-zinc-500">{t('ou connectez-vous')}</p>
      <AuthForm mode="login" next={path} />
    </div>
  )
}

export default async function Page({ searchParams }: Props) {
  const t = await getT()
  return (
    <main className="flex flex-1 items-start justify-center px-4 pt-6 pb-4 sm:pt-12">
      <Suspense fallback={<p className="text-zinc-500">{t('Chargement…')}</p>}>
        <Form searchParams={searchParams} />
      </Suspense>
    </main>
  )
}
