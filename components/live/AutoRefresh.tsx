'use client'

import { useRouter } from 'next/navigation'
import { useEffect } from 'react'
import { onResumeOrEvery } from '@/lib/live/catch-up'

/** Relit la page tant qu'elle est visible : le direct (Realtime) demande un compte. */
export function AutoRefresh({ everyMs }: { everyMs: number }) {
  const router = useRouter()
  useEffect(() => onResumeOrEvery(() => router.refresh(), everyMs), [router, everyMs])
  return null
}
