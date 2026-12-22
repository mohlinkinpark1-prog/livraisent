import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { LocaleProvider } from '@/components/i18n/LocaleProvider'
import { OrderStatusBadge } from '@/components/orders/OrderStatusBadge'
import { AR } from '@/lib/i18n/ar'
import { dirOf, isLocale, translate } from '@/lib/i18n/core'
import { formatDeliveries, formatRating } from '@/lib/queries/user-cards'

describe('traductions', () => {
  it('garde le français par défaut et traduit en arabe', () => {
    expect(translate('fr', 'Panier')).toBe('Panier')
    expect(translate('ar', 'Panier')).toBe('السلة')
  })
  it('affiche le français si la traduction manque', () => {
    expect(translate('ar', 'Texte inconnu')).toBe('Texte inconnu')
  })
  it('traduit les erreurs de la base qui contiennent une valeur', () => {
    expect(translate('ar', 'Prix de livraison entre 100 et 3000 DA')).toBe('سعر التوصيل بين 100 و3000 دج')
    expect(translate('fr', 'Prix de livraison entre 100 et 3000 DA')).toBe('Prix de livraison entre 100 et 3000 DA')
  })
  it('insère les valeurs', () => {
    expect(translate('fr', 'Commande chez {shop}', { shop: 'Épicerie' })).toBe('Commande chez Épicerie')
    expect(translate('ar', 'Commande chez {shop}', { shop: 'Épicerie' })).toBe('طلب من Épicerie')
  })
  it('les traductions gardent les mêmes valeurs à insérer', () => {
    for (const [fr, ar] of Object.entries(AR)) {
      const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
      expect(vars(ar), fr).toEqual(vars(fr))
    }
  })
  it('sens de lecture et langues valides', () => {
    expect(dirOf('ar')).toBe('rtl')
    expect(dirOf('fr')).toBe('ltr')
    expect(isLocale('ar')).toBe(true)
    expect(isLocale('en')).toBe(false)
  })
  it('fiches et notes en arabe', () => {
    const t = (s: string, v?: Record<string, string | number>) => translate('ar', s, v)
    expect(formatRating({ rating_avg: null, rating_count: 0 }, t)).toBe('جديد، لم يُقيَّم بعد')
    expect(formatDeliveries({ role: 'livreur', deliveries_count: 3 }, t)).toBe('3 توصيلات منجزة')
    expect(formatDeliveries({ role: 'livreur', deliveries_count: 3 })).toBe('3 courses livrées')
  })
  it('un composant client suit la langue choisie', () => {
    render(
      <LocaleProvider locale="ar">
        <OrderStatusBadge status="delivered" />
      </LocaleProvider>,
    )
    expect(screen.getByText('تم التسليم')).toBeTruthy()
  })
})
