import { House, Store } from 'lucide-react'
import Link from 'next/link'
import { planStops } from '@/lib/driver/stops'
import type { Point } from '@/lib/geo/distance'
import type { T } from '@/lib/i18n/core'
import type { Course } from '@/lib/queries/courses'

/** Deux courses à la fois : les arrêts dans l'ordre, chacun ouvre sa course. */
export function CourseStops({ courses, position, currentId, t }: { courses: Course[]; position: Point | null; currentId?: string; t: T }) {
  const stops = planStops(position, courses)
  return (
    <section aria-labelledby="arrets" className="card flex flex-col gap-2 p-4">
      <h2 id="arrets" className="text-lg font-bold">
        {courses.length > 1 ? t('Vos deux courses, dans l’ordre') : t('Votre autre course')}
      </h2>
      <ol className="flex flex-col gap-2">
        {stops.map((s, i) => {
          const Icon = s.kind === 'pickup' ? Store : House
          return (
            <li key={`${s.orderId}${s.kind}`}>
              <Link
                href={`/livreur/course/${s.orderId}`}
                aria-current={i === 0 ? 'step' : undefined}
                className={`flex min-h-12 items-center gap-3 rounded-xl px-3 py-2 text-sm ${i === 0 ? 'bg-brand text-brand-fg' : 'bg-brand-soft'}`}
              >
                <Icon aria-hidden className="h-5 w-5 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">
                    {s.kind === 'pickup' ? t('Récupérer') : t('Livrer')}
                    {s.name && (
                      <>
                        {' · '}
                        <bdi>{s.name}</bdi>
                      </>
                    )}
                  </span>
                  <span className="block truncate">{t(s.address)}</span>
                </span>
                {s.orderId === currentId && <span className="shrink-0 text-xs">{t('cette course')}</span>}
              </Link>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
