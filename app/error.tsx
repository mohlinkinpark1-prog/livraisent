'use client'

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
      <h1 className="text-xl font-semibold">Oups, un problème est survenu</h1>
      <p className="text-zinc-600 dark:text-zinc-400">Vérifiez votre connexion internet puis réessayez.</p>
      <button
        type="button"
        onClick={reset}
        className="rounded-lg bg-accent px-4 py-2 font-medium text-accent-fg hover:bg-accent-hover"
      >
        Réessayer
      </button>
    </main>
  )
}
