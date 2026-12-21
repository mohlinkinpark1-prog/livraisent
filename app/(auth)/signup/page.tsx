import type { Metadata } from 'next'
import { Suspense } from 'react'
import { AuthForm } from '@/components/auth/AuthForm'
import { safeNextPath, SIGNUP_INTENTS, type SignupIntent } from '@/lib/auth/validation'

export const metadata: Metadata = { title: 'Inscription · Wassalli' }

type Props = { searchParams: Promise<{ next?: string; as?: string }> }

async function Form({ searchParams }: Props) {
  const { next, as } = await searchParams
  const intent = (SIGNUP_INTENTS as readonly string[]).includes(as ?? '') ? (as as SignupIntent) : 'client'
  return <AuthForm mode="signup" next={safeNextPath(next)} intent={intent} />
}

export default function Page({ searchParams }: Props) {
  return (
    <main className="flex flex-1 items-start justify-center px-4 pt-6 pb-4 sm:pt-12">
      <Suspense fallback={<p className="text-zinc-500">Chargement…</p>}>
        <Form searchParams={searchParams} />
      </Suspense>
    </main>
  )
}
