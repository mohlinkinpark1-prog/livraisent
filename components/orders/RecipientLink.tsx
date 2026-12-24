'use client'

import { MessageCircle, RotateCcw } from 'lucide-react'
import { useState, useTransition } from 'react'
import { renewTrackingLink } from '@/app/actions/tracking'
import { useT } from '@/components/i18n/LocaleProvider'
import { whatsappUrl } from '@/lib/whatsapp'

/** L'expéditeur envoie au destinataire le lien de suivi et le code, dans un message déjà écrit. */
export function RecipientLink({ orderId, url, phone, code }: { orderId: string; url: string; phone: string; code: string | null }) {
  const t = useT()
  const [renewed, setRenewed] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const text = [t('Bonjour, un colis arrive pour vous avec Wassalli. Suivez-le ici : {url}', { url }), code && t('Code à donner au livreur quand vous avez le colis : {code}', { code })]
    .filter(Boolean)
    .join('\n')

  function renew() {
    if (!window.confirm(t('L’ancien lien ne marchera plus. Continuer ?'))) return
    startTransition(async () => {
      const r = await renewTrackingLink(orderId)
      setError(r.error ?? null)
      setRenewed(!r.error)
    })
  }

  return (
    <section aria-labelledby="destinataire" className="card flex flex-col gap-3 p-4">
      <h2 id="destinataire" className="font-medium">
        {t('Prévenir le destinataire')}
      </h2>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        {t('Il suit le colis sans compte. Le message contient aussi le code de livraison.')}
      </p>
      <a href={whatsappUrl(phone, text)} target="_blank" rel="noopener" className="btn-primary">
        <MessageCircle aria-hidden className="h-5 w-5" />
        {t('Envoyer le suivi sur WhatsApp')}
      </a>
      <button type="button" onClick={renew} disabled={pending} className="inline-flex min-h-11 items-center gap-2 self-start text-sm text-link underline">
        <RotateCcw aria-hidden className="h-4 w-4" />
        {pending ? t('Enregistrement…') : t('Envoyé à la mauvaise personne ? Changer le lien')}
      </button>
      {renewed && <p role="status" className="text-sm">{t('Nouveau lien prêt : envoyez-le de nouveau.')}</p>}
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {t(error)}
        </p>
      )}
    </section>
  )
}
