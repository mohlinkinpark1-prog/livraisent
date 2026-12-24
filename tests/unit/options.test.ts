import { describe, expect, it } from 'vitest'
import { addToCart, lineKey, setQuantity } from '@/lib/cart'
import { buildReorderCart } from '@/lib/orders/reorder'
import { optionsSchema, resolveChoices, type Choices, type OptionGroup } from '@/lib/shop/options'

const options: OptionGroup[] = [
  { name: 'Taille', multiple: false, choices: [{ name: 'M', price_dzd: 0 }, { name: 'L', price_dzd: 200 }] },
  { name: 'Suppléments', multiple: true, choices: [{ name: 'Fromage', price_dzd: 100 }, { name: 'Olives', price_dzd: 50 }] },
]

describe('choix sur un produit', () => {
  it('calcule libellé et prix comme la base, dans l’ordre du produit', () => {
    expect(resolveChoices(options, { Suppléments: ['Olives', 'Fromage'], Taille: ['L'] })).toEqual({ label: ' (L, Fromage, Olives)', extraDzd: 350 })
    expect(resolveChoices(options, { Taille: ['M'], Suppléments: [] })).toEqual({ label: ' (M)', extraDzd: 0 })
    expect(resolveChoices([], undefined)).toEqual({ label: '', extraDzd: 0 })
  })

  it('refuse un choix oublié, double, retiré ou inconnu', () => {
    const refused: Choices[] = [{}, { Taille: ['M', 'L'] }, { Taille: ['XL'] }, { Taille: ['M'], Couleur: ['Rouge'] }]
    for (const bad of refused) expect(resolveChoices(options, bad)).toBeNull()
  })

  it('valide la saisie de la boutique', () => {
    expect(optionsSchema.safeParse(options).success).toBe(true)
    expect(optionsSchema.safeParse([options[0], options[0]]).success).toBe(false)
    expect(optionsSchema.safeParse([{ ...options[0], choices: [] }]).success).toBe(false)
    expect(optionsSchema.safeParse([{ ...options[0], choices: [{ name: 'M', price_dzd: Number('abc') }] }]).success).toBe(false)
  })

  it('une ligne de panier par choix, quel que soit l’ordre', () => {
    const line = { productId: 'p', shopId: 's', name: 'Pizza', priceDzd: 500, quantity: 1 }
    let cart = addToCart(null, { ...line, choices: { Taille: ['M'], Suppléments: ['Fromage', 'Olives'] } }, 'S').cart
    cart = addToCart(cart, { ...line, choices: { Suppléments: ['Olives', 'Fromage'], Taille: ['M'] } }, 'S').cart
    cart = addToCart(cart, { ...line, choices: { Taille: ['L'] } }, 'S').cart
    expect(cart.lines.map((l) => l.quantity)).toEqual([2, 1])
    expect(setQuantity(cart, lineKey(cart.lines[0]), 0).lines).toEqual([cart.lines[1]])
  })

  it('recommander garde les choix, sauf ceux qui n’existent plus', () => {
    const product = { id: 'p', name: 'Pizza', price_dzd: 500, is_available: true, options }
    const items = [
      { product_id: 'p', product_name: 'Pizza (L)', quantity: 2, choices: { Taille: ['L'] } },
      { product_id: 'p', product_name: 'Pizza (XL)', quantity: 1, choices: { Taille: ['XL'] } },
    ]
    const { cart, missing } = buildReorderCart({ id: 's', name: 'S' }, items, [product])
    expect(cart?.lines).toEqual([{ productId: 'p', shopId: 's', name: 'Pizza (L)', priceDzd: 700, quantity: 2, choices: { Taille: ['L'] } }])
    expect(missing).toEqual(['Pizza (XL)'])
  })
})
