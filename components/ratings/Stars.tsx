import { Star } from 'lucide-react'

/** Note en étoiles (SVG), lue « 4 sur 5 » par les lecteurs d'écran. */
export function Stars({ value, label, className = 'h-4 w-4' }: { value: number; label: string; className?: string }) {
  const full = Math.round(value)
  return (
    <span role="img" aria-label={label} className="inline-flex gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} aria-hidden className={`${className} ${n <= full ? 'fill-amber-500 text-amber-500' : 'text-zinc-400 dark:text-zinc-600'}`} />
      ))}
    </span>
  )
}
