'use client'

import { Trash2 } from 'lucide-react'
import { useState, useTransition } from 'react'
import { deleteAddress } from '@/app/actions/addresses'
import { useT } from '@/components/i18n/LocaleProvider'
import type { SavedAddress } from '@/lib/queries/addresses'

export function AddressList({ addresses }: { addresses: SavedAddress[] }) {
  const t = useT()
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  return (
    <>
      <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
        {addresses.map((a) => (
          <li key={a.id} className="flex items-center justify-between gap-3 py-2">
            <div className="min-w-0">
              <p className="font-medium"><bdi>{t(a.label)}</bdi></p>
              <p className="text-sm text-zinc-500"><bdi>{t(a.address)}</bdi></p>
            </div>
            <button
              type="button"
              disabled={pending}
              aria-label={t('Supprimer {name}', { name: a.label })}
              onClick={() =>
                startTransition(async () => {
                  const r = await deleteAddress(a.id)
                  setError(r.error ?? null)
                })
              }
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-red-700 dark:text-red-400"
            >
              <Trash2 aria-hidden className="h-5 w-5" />
            </button>
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {t(error)}
        </p>
      )}
    </>
  )
}
