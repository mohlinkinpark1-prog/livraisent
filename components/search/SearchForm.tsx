import { ArrowRight, Search } from 'lucide-react'
import type { T } from '@/lib/i18n/core'

/**
 * Recherche de produits dans toutes les boutiques ouvertes. Simple formulaire
 * GET vers /recherche : marche sans JavaScript et se partage par lien.
 */
export function SearchForm({ t, defaultValue = '', className = '' }: { t: T; defaultValue?: string; className?: string }) {
  return (
    <form action="/recherche" method="get" role="search" className={`flex gap-2 ${className}`}>
      <label className="relative flex-1">
        <span className="sr-only">{t('Rechercher un produit')}</span>
        <Search aria-hidden className="pointer-events-none absolute start-4 top-1/2 h-5 w-5 -translate-y-1/2 text-zinc-500" />
        <input
          type="search"
          name="q"
          defaultValue={defaultValue}
          placeholder={t('Lait, pain, chargeur…')}
          autoComplete="off"
          enterKeyHint="search"
          maxLength={80}
          className="w-full min-h-13 rounded-full border bg-field py-3 ps-12 pe-4 text-base text-foreground"
        />
      </label>
      {/* mobile : une flèche, pour laisser la place au texte d'exemple */}
      <button type="submit" aria-label={t('Chercher')} className="btn-primary min-h-13 shrink-0 px-4.5 sm:px-6">
        <ArrowRight aria-hidden className="h-5 w-5 rtl:rotate-180 sm:hidden" />
        <span aria-hidden className="hidden sm:inline">{t('Chercher')}</span>
      </button>
    </form>
  )
}
