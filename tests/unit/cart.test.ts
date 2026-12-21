import { beforeEach, describe, expect, it } from 'vitest'
import { addToCart, cartCount, cartTotal, loadCart, saveCart, setQuantity, type Cart } from '@/lib/cart'

const pain = { productId: 'p1', shopId: 's1', name: 'Pain', priceDzd: 150, quantity: 1 }

describe('panier', () => {
  it('additionne la même ligne deux fois', () => {
    const one = addToCart(null, pain, 'Boulangerie')
    const two = addToCart(one.cart, pain, 'Boulangerie')
    expect(two.cart.lines[0].quantity).toBe(2)
    expect(two.replaced).toBe(false)
  })

  it('remplace le panier si autre boutique', () => {
    const cart: Cart = { shopId: 's1', shopName: 'A', lines: [pain] }
    const res = addToCart(cart, { productId: 'p2', shopId: 's2', name: 'Lait', priceDzd: 90, quantity: 1 }, 'B')
    expect(res.replaced).toBe(true)
    expect(res.cart.shopId).toBe('s2')
    expect(res.cart.shopName).toBe('B')
    expect(res.cart.lines).toHaveLength(1)
  })

  it('ne signale pas de remplacement quand le panier est vide', () => {
    expect(addToCart({ shopId: 's1', shopName: 'A', lines: [] }, { ...pain, shopId: 's2' }, 'B').replaced).toBe(false)
  })

  it('cartTotal somme les lignes', () => {
    expect(
      cartTotal({
        shopId: 's',
        shopName: 'x',
        lines: [
          { productId: 'a', shopId: 's', name: 'a', priceDzd: 100, quantity: 2 },
          { productId: 'b', shopId: 's', name: 'b', priceDzd: 50, quantity: 1 },
        ],
      }),
    ).toBe(250)
    expect(cartTotal(null)).toBe(0)
  })

  it('cartCount compte les articles', () => {
    expect(cartCount({ shopId: 's', shopName: 'x', lines: [{ ...pain, quantity: 3 }, { ...pain, productId: 'p2' }] })).toBe(4)
  })

  it('setQuantity(0) retire la ligne', () => {
    const cart: Cart = { shopId: 's', shopName: 'x', lines: [{ ...pain, quantity: 2 }] }
    expect(setQuantity(cart, 'p1', 0).lines).toHaveLength(0)
  })

  it('setQuantity borne entre 0 et 99 et arrondit', () => {
    const cart: Cart = { shopId: 's', shopName: 'x', lines: [pain] }
    expect(setQuantity(cart, 'p1', 500).lines[0].quantity).toBe(99)
    expect(setQuantity(cart, 'p1', 2.7).lines[0].quantity).toBe(2)
  })

  it('ne modifie jamais le panier reçu', () => {
    const cart: Cart = { shopId: 's1', shopName: 'A', lines: [pain] }
    addToCart(cart, pain, 'A')
    setQuantity(cart, 'p1', 5)
    expect(cart.lines[0].quantity).toBe(1)
  })
})

describe('sauvegarde locale', () => {
  beforeEach(() => localStorage.clear())

  it('relit le panier enregistré', () => {
    const cart: Cart = { shopId: 's1', shopName: 'A', lines: [pain] }
    saveCart(cart)
    expect(loadCart()).toEqual(cart)
  })

  it('renvoie null si absent ou invalide', () => {
    expect(loadCart()).toBeNull()
    localStorage.setItem('livraisent.cart', '{pas du json')
    expect(loadCart()).toBeNull()
    localStorage.setItem('livraisent.cart', JSON.stringify({ shopId: 1, lines: 'x' }))
    expect(loadCart()).toBeNull()
  })

  it('saveCart(null) ou panier vide efface la sauvegarde', () => {
    saveCart({ shopId: 's1', shopName: 'A', lines: [pain] })
    saveCart({ shopId: 's1', shopName: 'A', lines: [] })
    expect(localStorage.getItem('livraisent.cart')).toBeNull()
  })
})
