'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { submitDriverDocuments } from '@/app/actions/driver'
import { errorBox, inputClass, primaryButton } from '@/components/shop/boutique-ui'
import {
  compressPhoto,
  DOCUMENT_LABELS,
  documentPath,
  DRIVER_DOCS_BUCKET,
  isValidPlate,
  requiredDocuments,
  type DocumentType,
} from '@/lib/driver/documents'
import { createBrowserClient } from '@/lib/supabase/client'
import { useT } from '@/components/i18n/LocaleProvider'

type Props = {
  driverId: string
  vehicle: string
  uploaded: DocumentType[]
  plateNumber: string | null
  /** Motif du refus précédent, à corriger. */
  rejectionNote: string | null
}

/** Le livreur photographie ses documents puis les envoie pour validation. */
export function DriverDocumentsForm({ driverId, vehicle, uploaded, plateNumber, rejectionNote }: Props) {
  const t = useT()
  const router = useRouter()
  const docs = requiredDocuments(vehicle)
  const needsPlate = vehicle !== 'vélo'
  const [done, setDone] = useState<Set<DocumentType>>(new Set(uploaded))
  const [busy, setBusy] = useState<DocumentType | null>(null)
  const [plate, setPlate] = useState(plateNumber ?? '')
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  async function upload(doc: DocumentType, file: File | undefined) {
    if (!file) return
    setError(null)
    setBusy(doc)
    try {
      const photo = await compressPhoto(file)
      const { error: err } = await createBrowserClient()
        .storage.from(DRIVER_DOCS_BUCKET)
        .upload(documentPath(driverId, doc), photo, { contentType: 'image/jpeg', upsert: true })
      if (err) throw err
      setDone((s) => new Set(s).add(doc))
    } catch {
      setError(`${DOCUMENT_LABELS[doc].title} : la photo n’a pas pu être envoyée, réessayez`)
    } finally {
      setBusy(null)
    }
  }

  const missing = docs.filter((d) => !done.has(d))
  const ready = missing.length === 0 && (!needsPlate || isValidPlate(plate))

  return (
    <form
      className="card flex flex-col gap-4 p-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (needsPlate && !isValidPlate(plate)) {
          setError(t('Numéro d’immatriculation invalide (ex. 12345 116 16)'))
          return
        }
        setError(null)
        startTransition(async () => {
          const result = await submitDriverDocuments(needsPlate ? plate : '')
          if (result.error) setError(result.error)
          else router.refresh()
        })
      }}
    >
      <div>
        <h2 className="font-medium">{t('Vérification de votre compte')}</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {t('Avant votre première course, l’équipe Wassalli vérifie vos documents. Ils restent privés : seuls vous et l’équipe les voyez.')}
        </p>
      </div>
      {rejectionNote && (
        <p role="note" className="rounded-lg bg-amber-100 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          {t('À corriger :')} {rejectionNote}
        </p>
      )}

      <ul className="flex flex-col gap-3">
        {docs.map((doc) => (
          <li key={doc} className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
            <span className="text-sm">
              <span className="font-medium">{t(DOCUMENT_LABELS[doc].title)}</span>
              {done.has(doc) && <span className="text-green-700 dark:text-green-400"> · {t('envoyée ✓')}</span>}
              <br />
              <span className="text-zinc-500">{t(DOCUMENT_LABELS[doc].hint)}</span>
            </span>
            <label className={`btn-ghost min-h-11 cursor-pointer ${busy ? 'pointer-events-none opacity-60' : ''}`}>
              {busy === doc ? t('Envoi…') : done.has(doc) ? t('Remplacer') : t('Prendre la photo')}
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="sr-only"
                aria-label={t(DOCUMENT_LABELS[doc].title)}
                disabled={busy !== null}
                onChange={(e) => {
                  void upload(doc, e.target.files?.[0])
                  e.target.value = ''
                }}
              />
            </label>
          </li>
        ))}
      </ul>

      {needsPlate && (
        <label className="flex flex-col gap-1 text-sm">
          {t('Numéro d’immatriculation')}
          <input
            value={plate}
            onChange={(e) => setPlate(e.target.value.slice(0, 20))}
            placeholder="12345 116 16"
            inputMode="numeric"
            className={inputClass}
          />
        </label>
      )}

      {error && (
        <p role="alert" className={errorBox}>
          {t(error)}
        </p>
      )}
      <button type="submit" disabled={pending || busy !== null || !ready} className={`${primaryButton} min-h-12`}>
        {pending ? t('Envoi…') : t('Envoyer pour vérification')}
      </button>
      {missing.length > 0 && (
        <p className="text-xs text-zinc-500">{t('Il manque :')} {missing.map((d) => t(DOCUMENT_LABELS[d].title).toLowerCase()).join(', ')}.</p>
      )}
    </form>
  )
}
