import { Suspense } from 'react'
import { requireRole } from '@/lib/auth/require-role'

// Accueil de l'administration ; les tableaux arrivent avec la tâche 16 du plan.
async function AdminHome() {
  await requireRole('admin', '/admin')
  return (
    <>
      <h1 className="text-2xl font-semibold">Administration</h1>
      <p className="text-zinc-600 dark:text-zinc-400">Bientôt ici : boutiques, livreurs et commandes en cours.</p>
    </>
  )
}

export default function AdminPage() {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 p-4 sm:p-8">
      <Suspense fallback={<p className="text-zinc-500">Chargement…</p>}>
        <AdminHome />
      </Suspense>
    </main>
  )
}
