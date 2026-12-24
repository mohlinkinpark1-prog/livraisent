import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/app/actions/promo', () => ({ checkPromoCode: vi.fn() }))
vi.mock('@/app/actions/addresses', () => ({ saveAddress: vi.fn() }))
vi.mock('@/lib/orders/delivery-distance', () => ({ deliveryDistances: async () => [] }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/lib/orders/create-errand', () => ({ createErrand: vi.fn() }))
vi.mock('@/components/map/AddressPicker', () => ({ AddressPicker: () => null }))
const { ErrandForm } = await import('@/components/errand/ErrandForm')
const { translate } = await import('@/lib/i18n/core')

const range = { suggestedDzd: 200, minDzd: 100, maxDzd: 3000, purchaseMaxDzd: 10_000 }
const choosePurchase = () => fireEvent.click(screen.getByRole('radio', { name: 'Acheter pour moi' }))

describe('plafond des achats', () => {
  it('invité : propose de créer un compte au lieu du budget', () => {
    render(<ErrandForm feeRange={range} purchaseLimitDzd={0} />)
    expect(screen.queryByRole('link', { name: 'Créer un compte' })).toBeNull()
    choosePurchase()
    expect(screen.getByRole('link', { name: 'Créer un compte' })).toHaveAttribute('href', '/signup?next=/envoyer')
    expect(screen.queryByLabelText('Budget maximum des achats (DA)')).toBeNull()
  })

  it('nouveau client : budget limité à son plafond', () => {
    render(<ErrandForm feeRange={range} purchaseLimitDzd={2000} />)
    choosePurchase()
    const budget = screen.getByLabelText('Budget maximum des achats (DA)')
    expect(budget).toHaveAttribute('max', '2000')
    fireEvent.change(budget, { target: { value: '2001' } })
    expect(budget).toHaveAttribute('aria-invalid', 'true')
    fireEvent.change(budget, { target: { value: '2000' } })
    expect(budget).toHaveAttribute('aria-invalid', 'false')
    expect(screen.getByText(/Ce plafond augmente/)).toBeInTheDocument()
  })

  it('demande le numéro WhatsApp seulement s’il manque au compte', () => {
    const { unmount } = render(<ErrandForm feeRange={range} purchaseLimitDzd={2000} myPhone="0555123456" />)
    choosePurchase()
    expect(screen.queryByLabelText('Votre numéro WhatsApp')).toBeNull()
    unmount()
    render(<ErrandForm feeRange={range} purchaseLimitDzd={2000} />)
    choosePurchase()
    expect(screen.getByLabelText('Votre numéro WhatsApp')).toBeInTheDocument()
  })

  it('erreurs de la base traduites en arabe', () => {
    for (const fr of [
      "Votre budget d'achat est limité à 2000 DA pour le moment",
      "Vous avez déjà une demande d'achats en cours",
      'Créez un compte pour demander des achats',
      'Ajoutez votre numéro WhatsApp pour demander des achats',
    ]) expect(translate('ar', fr)).not.toBe(fr)
  })
})
