'use client'

import { useState } from 'react'
import { useT } from '@/components/i18n/LocaleProvider'
import type { MyProduct } from '@/lib/queries/boutique'
import { inputClass, secondaryButton } from './boutique-ui'
import { ProductAdminRow } from './ProductAdminRow'

const STEP = 50

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** « Mes produits » : un gros catalogue s'affiche par morceaux et se filtre par nom. */
export function ProductAdminList({ products }: { products: MyProduct[] }) {
  const t = useT()
  const [query, setQuery] = useState('')
  const [shown, setShown] = useState(STEP)
  const words = plain(query).split(/\s+/).filter(Boolean)
  const found = words.length === 0 ? products : products.filter((p) => words.every((w) => plain(p.name).includes(w)))

  return (
    <>
      {products.length > STEP && (
        <input
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setShown(STEP)
          }}
          aria-label={t('Chercher dans mes produits')}
          placeholder={t('Chercher dans mes produits')}
          className={inputClass}
        />
      )}
      {found.length === 0 && <p className="text-sm text-zinc-500">{t('Aucun produit trouvé pour « {q} »', { q: query.trim() })}</p>}
      <ul className="flex flex-col gap-2">
        {found.slice(0, shown).map((p) => (
          <ProductAdminRow key={p.id} product={p} />
        ))}
      </ul>
      {found.length > shown && (
        <button type="button" onClick={() => setShown(shown + STEP)} className={secondaryButton}>
          {t('Voir plus de produits')}
        </button>
      )}
    </>
  )
}
