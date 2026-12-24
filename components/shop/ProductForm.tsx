'use client'

import { useId, useRef, useState, useTransition } from 'react'
import { createProduct, updateProduct } from '@/app/actions/shop'
import { IMAGE_ACCEPT, IMAGE_EXTENSIONS, MAX_IMAGE_BYTES } from '@/lib/shop/images'
import { errorBox, inputClass, primaryButton, secondaryButton } from './boutique-ui'
import { useT } from '@/components/i18n/LocaleProvider'

export type ProductFormValues = { id: string; name: string; description: string | null; price_dzd: number }

/** Ajout (sans `product`) ou modification d'un produit, photo facultative. */
export function ProductForm({ product, onDone }: { product?: ProductFormValues; onDone?: () => void }) {
  const t = useT()
  const [name, setName] = useState(product?.name ?? '')
  const [description, setDescription] = useState(product?.description ?? '')
  const [price, setPrice] = useState(product ? String(product.price_dzd) : '')
  const [image, setImage] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const fileRef = useRef<HTMLInputElement>(null)
  const photoLabel = useId()

  function pickImage(file: File | null) {
    setError(null)
    if (file && !IMAGE_EXTENSIONS[file.type]) {
      setError(t('Photo refusée : formats acceptés JPEG, PNG ou WebP'))
      return
    }
    if (file && file.size > MAX_IMAGE_BYTES) {
      setError(t('Photo trop lourde (2 Mo maximum)'))
      return
    }
    setImage(file)
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const priceDzd = Number(price.replace(/\s/g, ''))
    setError(null)
    startTransition(async () => {
      const input = { name, description, priceDzd, image }
      const result = product ? await updateProduct(product.id, input) : await createProduct(input)
      if (result.error) {
        setError(result.error)
        return
      }
      if (!product) {
        setName('')
        setDescription('')
        setPrice('')
        setImage(null)
        if (fileRef.current) fileRef.current.value = ''
      }
      onDone?.()
    })
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3" aria-label={product ? t('Modifier {name}', { name: product.name }) : t('Ajouter un produit')}>
      <label className="flex flex-col gap-1 text-sm">
        {t('Nom du produit')}
        <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} className={inputClass} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {t('Description (facultatif)')}
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} rows={2} className={inputClass} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {t('Prix en dinars (DA)')}
        <input
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          inputMode="numeric"
          pattern="[0-9 ]*"
          required
          className={inputClass}
        />
      </label>
      <div className="flex flex-col gap-1 text-sm">
        <span id={photoLabel}>{product ? t('Remplacer la photo (facultatif)') : t('Photo (facultatif, 2 Mo maximum)')}</span>
        <label className="flex flex-wrap items-center gap-3 rounded-xl has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent">
          {/* Bouton traduit : le champ natif afficherait « Choose File » selon la langue du navigateur */}
          <span className={`${secondaryButton} cursor-pointer`}>{t('Choisir une photo')}</span>
          <span className="min-w-0 truncate text-zinc-500"><bdi>{image ? image.name : t('Aucune photo choisie')}</bdi></span>
          <input
            ref={fileRef}
            type="file"
            accept={IMAGE_ACCEPT}
            aria-labelledby={photoLabel}
            onChange={(e) => pickImage(e.target.files?.[0] ?? null)}
            className="sr-only"
          />
        </label>
      </div>
      {error && (
        <p role="alert" className={errorBox}>
          {t(error)}
        </p>
      )}
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className={primaryButton}>
          {pending ? t('Enregistrement…') : product ? t('Enregistrer') : t('Ajouter le produit')}
        </button>
        {product && onDone && (
          <button type="button" onClick={onDone} className={secondaryButton}>
            {t('Annuler')}
          </button>
        )}
      </div>
    </form>
  )
}
