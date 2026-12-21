import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AddToCartButton } from '@/components/cart/AddToCartButton'
import { loadCart, saveCart } from '@/lib/cart'

const product = { id: 'p2', shop_id: 's2', name: 'Lait', description: null, price_dzd: 120, image_url: null }

describe('AddToCartButton', () => {
  beforeEach(() => localStorage.clear())

  it('ajoute le produit au panier', async () => {
    render(<AddToCartButton product={product} shopName="Épicerie" />)
    await userEvent.click(screen.getByRole('button', { name: /Ajouter/ }))
    expect(loadCart()?.lines).toEqual([{ productId: 'p2', shopId: 's2', name: 'Lait', priceDzd: 120, quantity: 1 }])
  })

  it('ajoute à un panier d’une autre boutique sans le vider', async () => {
    saveCart({ shops: { s1: 'Boulangerie' }, lines: [{ productId: 'p1', shopId: 's1', name: 'Pain', priceDzd: 20, quantity: 1 }] })
    render(<AddToCartButton product={product} shopName="Épicerie" />)
    await userEvent.click(screen.getByRole('button', { name: /Ajouter/ }))
    expect(screen.getByRole('status')).toHaveTextContent('Ajouté au panier')
    expect(loadCart()?.shops).toEqual({ s1: 'Boulangerie', s2: 'Épicerie' })
  })

  it('est désactivé si la boutique est fermée', () => {
    render(<AddToCartButton product={product} shopName="Épicerie" disabled />)
    expect(screen.getByRole('button', { name: /Ajouter/ })).toBeDisabled()
  })
})
