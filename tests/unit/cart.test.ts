import { beforeEach, describe, expect, it } from 'vitest'
import { addToCart, cartCount, cartGroups, cartTotal, loadCart, removeShop, saveCart, setQuantity, type Cart } from '@/lib/cart'

const pain = { productId: 'p1', shopId: 's1', name: 'Pain', priceDzd: 150, quantity: 1 }

describe('panier', () => {
  it('additionne la même ligne deux fois', () => {
    const one = addToCart(null, pain, 'Boulangerie')
    const two = addToCart(one.cart, pain, 'Boulangerie')
    expect(two.cart.lines[0].quantity).toBe(2)
    expect(two.tooManyShops).toBe(false)
  })

  it('mélange plusieurs boutiques, regroupées par boutique', () => {
    const cart: Cart = { shops: { s1: 'A' }, lines: [pain] }
    const res = addToCart(cart, { productId: 'p2', shopId: 's2', name: 'Lait', priceDzd: 90, quantity: 2 }, 'B')
    expect(res.tooManyShops).toBe(false)
    expect(cartGroups(res.cart)).toEqual([
      { shopId: 's1', shopName: 'A', lines: [pain], subtotalDzd: 150 },
      { shopId: 's2', shopName: 'B', lines: [{ productId: 'p2', shopId: 's2', name: 'Lait', priceDzd: 90, quantity: 2 }], subtotalDzd: 180 },
    ])
    expect(removeShop(res.cart, 's1')).toEqual({ shops: { s2: 'B' }, lines: [res.cart.lines[1]] })
  })

  it('refuse une quatrième boutique sans toucher au panier', () => {
    let cart: Cart | null = null
    for (const id of ['s1', 's2', 's3']) cart = addToCart(cart, { ...pain, productId: `p-${id}`, shopId: id }, id).cart
    const res = addToCart(cart, { ...pain, productId: 'p4', shopId: 's4' }, 's4')
    expect(res.tooManyShops).toBe(true)
    expect(res.cart).toBe(cart)
  })

  it('cartTotal somme les lignes', () => {
    expect(
      cartTotal({
        shops: { s: 'x' },
        lines: [
          { productId: 'a', shopId: 's', name: 'a', priceDzd: 100, quantity: 2 },
          { productId: 'b', shopId: 's', name: 'b', priceDzd: 50, quantity: 1 },
        ],
      }),
    ).toBe(250)
    expect(cartTotal(null)).toBe(0)
  })

  it('cartCount compte les articles', () => {
    expect(cartCount({ shops: { s: 'x' }, lines: [{ ...pain, quantity: 3 }, { ...pain, productId: 'p2' }] })).toBe(4)
  })

  it('setQuantity(0) retire la ligne', () => {
    const cart: Cart = { shops: { s: 'x' }, lines: [{ ...pain, quantity: 2 }] }
    expect(setQuantity(cart, 'p1', 0).lines).toHaveLength(0)
  })

  it('setQuantity borne entre 0 et 99 et arrondit', () => {
    const cart: Cart = { shops: { s: 'x' }, lines: [pain] }
    expect(setQuantity(cart, 'p1', 500).lines[0].quantity).toBe(99)
    expect(setQuantity(cart, 'p1', 2.7).lines[0].quantity).toBe(2)
  })

  it('ne modifie jamais le panier reçu', () => {
    const cart: Cart = { shops: { s1: 'A' }, lines: [pain] }
    addToCart(cart, pain, 'A')
    setQuantity(cart, 'p1', 5)
    expect(cart.lines[0].quantity).toBe(1)
  })
})

describe('sauvegarde locale', () => {
  beforeEach(() => localStorage.clear())

  it('relit le panier enregistré', () => {
    const cart: Cart = { shops: { s1: 'A' }, lines: [pain] }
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

  it('reprend un panier de l’ancien format (une boutique)', () => {
    localStorage.setItem('livraisent.cart', JSON.stringify({ shopId: 's1', shopName: 'A', lines: [pain] }))
    expect(loadCart()).toEqual({ shops: { s1: 'A' }, lines: [pain] })
  })

  it('saveCart(null) ou panier vide efface la sauvegarde', () => {
    saveCart({ shops: { s1: 'A' }, lines: [pain] })
    saveCart({ shops: { s1: 'A' }, lines: [] })
    expect(localStorage.getItem('livraisent.cart')).toBeNull()
  })
})
