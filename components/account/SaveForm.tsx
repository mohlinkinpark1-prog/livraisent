'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition, type ReactNode } from 'react'
import { useT } from '@/components/i18n/LocaleProvider'
import { errorBox, primaryButton } from '@/components/shop/boutique-ui'

type Props = {
  children: ReactNode
  onSave: (form: FormData) => Promise<{ error?: string }>
  label?: string
  /** Vide les champs après l'enregistrement (mot de passe). */
  resetOnSave?: boolean
}

/** Formulaire avec bouton « Enregistrer », erreur et confirmation. */
export function SaveForm({ children, onSave, label = 'Enregistrer', resetOnSave = false }: Props) {
  const t = useT()
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [pending, startTransition] = useTransition()
  return (
    <form
      className="flex flex-col gap-3"
      onChange={() => setSaved(false)}
      onSubmit={(e) => {
        e.preventDefault()
        const form = e.currentTarget
        setError(null)
        setSaved(false)
        startTransition(async () => {
          const r = await onSave(new FormData(form))
          if (r.error) return setError(r.error)
          if (resetOnSave) form.reset()
          setSaved(true)
          router.refresh()
        })
      }}
    >
      {children}
      {error && (
        <p role="alert" className={errorBox}>
          {t(error)}
        </p>
      )}
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className={`${primaryButton} min-h-11`}>
          {pending ? t('Enregistrement…') : t(label)}
        </button>
        {saved && (
          <span role="status" className="text-sm text-link">
            {t('Enregistré')}
          </span>
        )}
      </div>
    </form>
  )
}
