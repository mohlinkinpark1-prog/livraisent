'use client'

import { SendHorizontal } from 'lucide-react'
import { useEffect, useRef, useState, useTransition } from 'react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { sendMessage } from '@/app/actions/messages'
import { useLocale, useT } from '@/components/i18n/LocaleProvider'
import { dateLocale } from '@/lib/i18n/core'
import { mergeMessage, type OrderMessage } from '@/lib/queries/messages'
import { createBrowserClient } from '@/lib/supabase/client'
import { authRealtime } from '@/lib/supabase/realtime'

type Props = {
  orderId: string
  userId: string
  /** Qui écrit : propose des réponses rapides adaptées. */
  role: 'customer' | 'driver'
  initialMessages: OrderMessage[]
}

const QUICK: Record<Props['role'], string[]> = {
  driver: ['J’arrive dans 5 minutes', 'Je suis devant', 'Je suis au point de départ'],
  customer: ['Je descends', 'Appelez-moi en arrivant', 'Merci !'],
}

/** Conversation en direct entre le client et le livreur pendant la course. */
export function OrderChat({ orderId, userId, role, initialMessages }: Props) {
  const t = useT()
  const locale = useLocale()
  const [messages, setMessages] = useState(initialMessages)
  // Messages arrivés pendant une coupure du direct : la page rechargée les apporte
  const [seen, setSeen] = useState(initialMessages.length)
  if (initialMessages.length !== seen) {
    setSeen(initialMessages.length)
    setMessages((prev) => initialMessages.reduce(mergeMessage, prev))
  }
  const [draft, setDraft] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const listRef = useRef<HTMLOListElement>(null)

  useEffect(() => {
    const supabase = createBrowserClient()
    let channel: RealtimeChannel | null = null
    let cancelled = false
    void authRealtime(supabase).then(() => {
      if (cancelled) return
      channel = supabase
        .channel(`chat:${orderId}`)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'order_messages', filter: `order_id=eq.${orderId}` }, (payload) => {
          setMessages((prev) => mergeMessage(prev, payload.new as OrderMessage))
        })
        .subscribe()
    })
    return () => {
      cancelled = true
      if (channel) void supabase.removeChannel(channel)
    }
  }, [orderId])

  useEffect(() => {
    const el = listRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages.length])

  function send(text: string) {
    const body = text.trim()
    if (!body || pending) return
    setError(null)
    startTransition(async () => {
      const res = await sendMessage(orderId, body)
      if ('error' in res) {
        setError(res.error)
        return
      }
      setDraft('')
      setMessages((prev) => mergeMessage(prev, res.message))
    })
  }

  const time = (iso: string) =>
    new Date(iso).toLocaleTimeString(dateLocale(locale), { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Algiers' })

  return (
    <section aria-labelledby="chat" className="card flex flex-col gap-3 p-4">
      <h2 id="chat" className="scroll-mt-24 font-medium">
        {role === 'driver' ? t('Messages avec le client') : t('Messages avec le livreur')}
      </h2>

      {messages.length === 0 ? (
        <p className="text-sm text-zinc-500">{t('Aucun message pour l’instant.')}</p>
      ) : (
        <ol ref={listRef} aria-live="polite" className="flex max-h-72 flex-col gap-2 overflow-y-auto">
          {messages.map((m) => {
            const mine = m.sender_id === userId
            return (
              <li key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                <span
                  className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-sm ${
                    mine ? 'bg-brand text-brand-fg' : 'bg-black/[0.05] dark:bg-white/[0.08]'
                  }`}
                >
                  {m.body}
                </span>
                <span className="px-1 text-[11px] text-zinc-500 tabular-nums">{time(m.created_at)}</span>
              </li>
            )
          })}
        </ol>
      )}

      <div className="flex flex-wrap gap-2">
        {QUICK[role].map((q) => (
          <button
            key={q}
            type="button"
            disabled={pending}
            onClick={() => send(t(q))}
            className="rounded-full border border-black/10 px-3 py-1.5 text-sm hover:bg-brand-soft disabled:opacity-50 dark:border-white/15"
          >
            {t(q)}
          </button>
        ))}
      </div>

      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          send(draft)
        }}
      >
        <label className="sr-only" htmlFor={`chat-${orderId}`}>
          {t('Votre message')}
        </label>
        <textarea
          id={`chat-${orderId}`}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              send(draft)
            }
          }}
          rows={1}
          maxLength={500}
          placeholder={t('Votre message')}
          className="min-h-11 flex-1 resize-none rounded-xl border bg-surface px-3 py-2.5 text-base"
        />
        <button type="submit" disabled={pending || !draft.trim()} className="btn-primary min-h-11 px-4" aria-label={t('Envoyer')}>
          <SendHorizontal aria-hidden className="h-5 w-5 rtl:-scale-x-100" />
        </button>
      </form>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {t(error)}
        </p>
      )}
    </section>
  )
}
