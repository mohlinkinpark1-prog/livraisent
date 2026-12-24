'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { adminUpdateShop } from '@/app/actions/admin'
import { registerShop, updateShopSettings } from '@/app/actions/shop'
import { AddressPicker, type AddressValue } from '@/components/map/AddressPicker'
import type { MyShop } from '@/lib/queries/boutique'
import { guessCategory, isShopCategory, SHOP_CATEGORIES } from '@/lib/shop/categories'
import { errorBox, inputClass, primaryButton } from './boutique-ui'
import { useT } from '@/components/i18n/LocaleProvider'

/**
 * Inscription d'une nouvelle boutique (sans `shop`) ou modification de ses informations.
 * `adminOwnerId` : l'admin corrige la boutique de ce compte à sa place.
 */
export function ShopDetailsForm({ shop, adminOwnerId }: { shop?: MyShop; adminOwnerId?: string }) {
  const t = useT()
  const router = useRouter()
  const [name, setName] = useState(shop?.name ?? '')
  const [description, setDescription] = useState(shop?.description ?? '')
  const [phone, setPhone] = useState(shop?.phone ?? '')
  const [category, setCategory] = useState<string>(
    shop && isShopCategory(shop.category) ? shop.category : guessCategory(shop?.name ?? '', shop?.description),
  )
  const [address, setAddress] = useState<AddressValue | null>(
    shop ? { address: shop.address, lat: shop.lat, lng: shop.lng } : null,
  )
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [pending, startTransition] = useTransition()

  function submit(e: React.FormEvent) {
    e.preventDefault()
    setSaved(false)
    if (!address) {
      setError(t('Choisissez l’adresse de la boutique'))
      return
    }
    setError(null)
    startTransition(async () => {
      const base = { name, phone, address: address.address, lat: address.lat, lng: address.lng }
      const settings = { ...base, description, category }
      const result = adminOwnerId
        ? await adminUpdateShop(adminOwnerId, settings)
        : shop
          ? await updateShopSettings(settings)
          : await registerShop(base)
      if (result.error) {
        setError(result.error)
        return
      }
      setSaved(true)
      router.refresh()
    })
  }

  return (
    <form onSubmit={submit} className="card p-4 flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm">
        {t('Nom de la boutique')}
        <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} className={inputClass} />
      </label>
      {shop && (
        <label className="flex flex-col gap-1 text-sm">
          {t('Type de boutique')}
          <select value={category} onChange={(e) => setCategory(e.target.value)} className={inputClass}>
            {SHOP_CATEGORIES.map((c) => (
              <option key={c.slug} value={c.slug}>
                {t(c.label)}
              </option>
            ))}
          </select>
          <span className="text-xs text-zinc-500">{t('Les clients filtrent les boutiques par type sur l’accueil.')}</span>
        </label>
      )}
      {shop && (
        <label className="flex flex-col gap-1 text-sm">
          {t('Description (facultatif)')}
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} rows={2} className={inputClass} />
        </label>
      )}
      <label className="flex flex-col gap-1 text-sm">
        {t('Téléphone de la boutique')}
        <input
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          inputMode="tel"
          placeholder="0555123456"
          required
          className={inputClass}
        />
      </label>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm">{t('Adresse de la boutique (les livreurs viennent la chercher ici)')}</legend>
        <AddressPicker value={address} onChange={setAddress} label="Adresse de la boutique" markerLabel="Votre boutique" summaryLabel="Adresse :" />
      </fieldset>
      {error && (
        <p role="alert" className={errorBox}>
          {t(error)}
        </p>
      )}
      {saved && shop && <p className="text-sm text-link">{t('Réglages enregistrés.')}</p>}
      <button type="submit" disabled={pending} className={primaryButton}>
        {pending ? t('Enregistrement…') : shop ? t('Enregistrer') : t('Ouvrir ma boutique')}
      </button>
    </form>
  )
}
