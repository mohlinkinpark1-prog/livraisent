'use client'

/** Grand interrupteur d'état (en ligne, boutique ouverte) : vert quand il est allumé. */
export function SwitchCard({ on, title, action, pending, onToggle }: { on: boolean; title: string; action: string; pending: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={pending}
      onClick={onToggle}
      className={`flex min-h-18 items-center justify-between gap-4 rounded-3xl px-5 py-3 text-start transition disabled:opacity-60 ${
        on ? 'bg-emerald-800 text-white' : 'card text-foreground'
      }`}
    >
      <span>
        <span className="block text-lg leading-snug font-bold">{title}</span>
        <span className={`block text-sm ${on ? 'text-emerald-50' : 'text-zinc-500'}`}>{pending ? '…' : action}</span>
      </span>
      <span aria-hidden className={`flex h-8 w-14 shrink-0 rounded-full p-1 transition ${on ? 'justify-end bg-white/30' : 'bg-field-line'}`}>
        <span className="h-6 w-6 rounded-full bg-white shadow-md" />
      </span>
    </button>
  )
}
