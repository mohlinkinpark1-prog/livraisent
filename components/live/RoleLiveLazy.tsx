'use client'

import dynamic from 'next/dynamic'

/**
 * Le temps réel (Supabase Realtime, ~240 Ko de JS) n'est chargé que pour une
 * personne connectée : un visiteur ne le télécharge jamais.
 */
export const RoleLiveLazy = dynamic(() => import('./RoleLive').then((m) => m.RoleLive), { ssr: false })
