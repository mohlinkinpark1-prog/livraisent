'use client'

import { Check, MessageCircle, Phone } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { confirmClient } from '@/app/actions/confirm-client'
import { useT } from '@/components/i18n/LocaleProvider'
import { errorBox, primaryButton, secondaryButton } from '@/components/shop/boutique-ui'
import { AUTO_CONFIRM, confirmUrl, orderRef, whatsappUrl } from '@/lib/whatsapp'

const notice = 'rounded-lg bg-amber-100 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200'

/** Rappel court sur une carte de course ou de commande. */
export function UnconfirmedBadge() {
  const t = useT()
  return <p className={notice}>{t('Client pas encore confirmé par WhatsApp.')}</p>
}

/** Côté client : envoyer à Wassalli le message WhatsApp qui prouve que le numéro est le sien. */
export function ConfirmByWhatsApp({ orderId, phone }: { orderId: string; phone: string | null }) {
  const t = useT()
  const text = t('Bonjour Wassalli, je confirme ma commande n° {ref}. Mon numéro : {phone}', { ref: orderRef(orderId), phone: phone ?? '' })
  return (
    <section aria-labelledby="confirmer" className="card flex flex-col gap-3 p-4">
      <h2 id="confirmer" className="text-lg font-semibold">
        {t('Confirmez votre commande sur WhatsApp')}
      </h2>
      <p className="text-sm">
        {t('Le message est déjà écrit : envoyez-le depuis votre numéro')} <bdi dir="ltr" className="font-medium">{phone}</bdi>.{' '}
        {t('Le livreur n’achète et ne récupère rien avant votre confirmation.')}
      </p>
      <a href={confirmUrl(text)} target="_blank" rel="noopener" className={`${primaryButton} min-h-14 text-lg`}>
        <MessageCircle aria-hidden className="h-6 w-6" />
        {t('Confirmer sur WhatsApp')}
      </a>
      <p className="text-xs text-zinc-500">
        {AUTO_CONFIRM
          ? t('Votre numéro est confirmé tout seul, quelques secondes après l’envoi. Si WhatsApp vous propose de partager votre numéro, acceptez.')
          : t('Message envoyé ? Cette page se met à jour dès que nous l’avons vu. Le livreur peut aussi vous écrire ou vous appeler.')}
      </p>
    </section>
  )
}

/** Côté client : un message envoyé suffit pour recevoir la suite sur WhatsApp (24 h, règle de Meta). */
export function TrackByWhatsApp({ orderId }: { orderId: string }) {
  const t = useT()
  if (!AUTO_CONFIRM) return null
  const text = t('Bonjour Wassalli, je veux suivre ma commande n° {ref}.', { ref: orderRef(orderId) })
  return (
    <div className="flex flex-col gap-1">
      <a href={confirmUrl(text)} target="_blank" rel="noopener" className="btn-ghost">
        <MessageCircle aria-hidden className="h-5 w-5" />
        {t('Suivre ma commande sur WhatsApp')}
      </a>
      <p className="text-xs text-zinc-500">
        {t('Envoyez le message déjà écrit : les étapes vous arrivent sur WhatsApp pendant 24 heures.')}
      </p>
    </div>
  )
}

/** Côté livreur : tant que le client n'a pas répondu, ni achat ni récupération. */
export function DriverConfirmClient({ orderId, phone }: { orderId: string; phone: string | null }) {
  const t = useT()
  const text = t('Bonjour, je suis votre livreur Wassalli. Confirmez-vous votre commande n° {ref} ? Répondez OUI et je m’en occupe.', { ref: orderRef(orderId) })
  return (
    <section aria-labelledby="confirmer" className="card flex flex-col gap-3 p-4">
      <h2 id="confirmer" className="text-lg font-semibold">
        {t('Client pas encore confirmé')}
      </h2>
      <p className={notice}>{t('N’achetez rien et ne récupérez rien avant sa réponse. S’il ne répond pas, rendez la course.')}</p>
      {phone && (
        <>
          <a href={whatsappUrl(phone, text)} target="_blank" rel="noopener" className={`${primaryButton} min-h-12`}>
            <MessageCircle aria-hidden className="h-5 w-5" />
            {t('Écrire au client sur WhatsApp')}
          </a>
          <a href={`tel:${phone}`} className="btn-ghost">
            <Phone aria-hidden className="h-5 w-5" />
            {t('Appeler le client')} ({phone})
          </a>
        </>
      )}
      <ConfirmClientButton orderId={orderId} label={t('Le client m’a répondu, il confirme')} question={t('Le client vous a bien répondu et confirme sa commande ?')} />
    </section>
  )
}

/** Bouton « confirmé », pour le livreur et l'admin. */
export function ConfirmClientButton({ orderId, label, question }: { orderId: string; label: string; question: string }) {
  const t = useT()
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (!window.confirm(question)) return
          setError(null)
          startTransition(async () => {
            const r = await confirmClient(orderId)
            if (r.error) setError(r.error)
            else router.refresh()
          })
        }}
        className={`${secondaryButton} min-h-12`}
      >
        <Check aria-hidden className="h-5 w-5" />
        {pending ? t('Enregistrement…') : label}
      </button>
      {error && (
        <p role="alert" className={errorBox}>
          {t(error)}
        </p>
      )}
    </div>
  )
}
