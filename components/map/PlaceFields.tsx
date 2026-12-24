'use client'

import { Camera, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useT } from '@/components/i18n/LocaleProvider'
import type { Place } from '@/lib/orders/place'
import { DOOR_PHOTOS_BUCKET, PHOTO_URL_SECONDS } from '@/lib/photos'
import { uploadPhoto } from '@/lib/photos-upload'
import { createBrowserClient } from '@/lib/supabase/client'

/** Repère écrit et photo de la porte, pour que le livreur trouve sans appeler. */
export function PlaceFields({ place, onChange }: { place: Place; onChange: (p: Place) => void }) {
  const t = useT()
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** Lien temporaire de la photo affichée, avec son chemin : une autre adresse a une autre photo. */
  const [preview, setPreview] = useState<{ path: string; url: string } | null>(null)
  const path = place.photoPath

  useEffect(() => {
    if (!path) return
    let cancelled = false
    void createBrowserClient()
      .storage.from(DOOR_PHOTOS_BUCKET)
      .createSignedUrl(path, PHOTO_URL_SECONDS)
      .then(({ data }) => {
        if (!cancelled && data) setPreview({ path, url: data.signedUrl })
      })
    return () => {
      cancelled = true
    }
  }, [path])

  async function pick(file: File | undefined) {
    if (!file) return
    setError(null)
    setUploading(true)
    const { data } = await createBrowserClient().auth.getClaims()
    const userId = data?.claims?.sub
    const next = `${userId}/${crypto.randomUUID()}.jpg`
    const failed = userId ? await uploadPhoto(DOOR_PHOTOS_BUCKET, next, file) : 'Connectez-vous'
    setUploading(false)
    if (failed) setError(failed)
    else onChange({ ...place, photoPath: next })
  }

  return (
    <div className="flex flex-col gap-3">
      <label className="flex flex-col gap-1 text-sm">
        {t('Repère (facultatif)')}
        <input
          value={place.landmark}
          onChange={(e) => onChange({ ...place, landmark: e.target.value })}
          maxLength={200}
          placeholder={t('Ex. portail vert, en face de la mosquée')}
          className="border bg-surface px-4 py-3 text-base"
        />
      </label>
      {path && (
        <div className="flex items-center gap-3">
          {preview?.path === path ? (
            // eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire, pas d'optimisation
            <img src={preview.url} alt={t('Photo de la porte')} className="h-24 w-24 rounded-xl object-cover" />
          ) : (
            <p className="text-sm">{t('Photo ajoutée')}</p>
          )}
          <button type="button" onClick={() => onChange({ ...place, photoPath: null })} className="inline-flex min-h-11 items-center gap-2 text-sm text-link underline">
            <Trash2 aria-hidden className="h-4 w-4" />
            {t('Retirer la photo')}
          </button>
        </div>
      )}
      <label className="btn-ghost w-full focus-within:outline-2">
        <Camera aria-hidden className="h-5 w-5" />
        {uploading ? t('Envoi de la photo…') : path ? t('Changer la photo') : t('Photo de la porte (facultatif)')}
        <input
          type="file"
          accept="image/*"
          disabled={uploading}
          className="sr-only"
          onChange={(e) => {
            void pick(e.target.files?.[0])
            e.target.value = ''
          }}
        />
      </label>
      <p className="text-xs text-zinc-500">{t('Seul votre livreur les voit, pendant la course.')}</p>
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {t(error)}
        </p>
      )}
    </div>
  )
}
