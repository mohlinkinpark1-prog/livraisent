'use client'

import { useState, useTransition } from 'react'
import { replyWhatsapp } from '@/app/actions/admin'
import { errorBox, inputClass, primaryButton } from '@/components/shop/boutique-ui'

/** Répond à une personne depuis le numéro de Wassalli. */
export function ReplyWhatsapp({ ids, name }: { ids: string[]; name: string }) {
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        startTransition(async () => {
          const r = await replyWhatsapp(ids, text)
          setError(r.error ?? null)
          if (!r.error) setText('')
        })
      }}
    >
      <textarea
        aria-label={`Répondre à ${name}`}
        placeholder="Votre réponse…"
        dir="auto"
        required
        maxLength={1000}
        rows={2}
        value={text}
        onChange={(e) => setText(e.target.value)}
        className={inputClass}
      />
      {error && (
        <p role="alert" className={errorBox}>
          {error}
        </p>
      )}
      <button type="submit" disabled={pending || !text.trim()} className={`${primaryButton} self-start`}>
        {pending ? 'Envoi…' : 'Envoyer'}
      </button>
    </form>
  )
}
