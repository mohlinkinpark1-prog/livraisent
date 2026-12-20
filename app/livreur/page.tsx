import { Suspense } from 'react'
import { requireRole } from '@/lib/auth/require-role'

// Accueil de l'espace livreur. L'inscription, la disponibilité et les courses
// arrivent avec les tâches 11 à 13 du plan.
async function LivreurHome() {
  const profile = await requireRole(['client', 'livreur'], '/livreur')
  if (profile.role === 'client') {
    return (
      <>
        <h1 className="text-2xl font-semibold">Devenir livreur</h1>
        <p className="text-zinc-600 dark:text-zinc-400">L’inscription des livreurs ouvre bientôt.</p>
      </>
    )
  }
  return (
    <>
      <h1 className="text-2xl font-semibold">Mes courses</h1>
      <p className="text-zinc-600 dark:text-zinc-400">
        Bientôt ici : passer en ligne, voir les courses prêtes près de vous et les accepter.
      </p>
    </>
  )
}

export default function LivreurPage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 p-4 sm:p-8">
      <Suspense fallback={<p className="text-zinc-500">Chargement…</p>}>
        <LivreurHome />
      </Suspense>
    </main>
  )
}
