'use client'

import type { ReactNode } from 'react'
import { signOut } from '@/app/(auth)/actions'
import { detachDevice } from '@/lib/notifications/detach'

/** Déconnexion : l'appareil ne reçoit plus les notifications du compte quitté. */
export function SignOutForm({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <form
      className={className}
      action={async () => {
        await detachDevice()
        await signOut()
      }}
    >
      {children}
    </form>
  )
}
