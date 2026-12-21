import { describe, expect, it } from 'vitest'
import { categoryLabel, guessCategory, isShopCategory, SHOP_CATEGORIES } from '@/lib/shop/categories'
import { searchWords } from '@/lib/queries/shops'

describe('guessCategory', () => {
  it.each([
    ['Supérette El Baraka', 'Épicerie, produits laitiers', 'epicerie'],
    ['Boulangerie Ennour', 'Pain chaud', 'boulangerie'],
    ['Phone Store Blida', 'Accessoires téléphone, chargeurs', 'telephonie'],
    ['Boucherie du marché', null, 'boucherie'],
    ['Pizzeria Napoli', null, 'restaurant'],
    ['مخبزة النور', null, 'boulangerie'],
    ['Primeur Ali', 'Fruits frais', 'fruits-legumes'],
    ['Parapharmacie Sana', null, 'beaute'],
    ['Chez Karim', null, 'autre'],
  ])('%s → %s', (name, description, expected) => {
    expect(guessCategory(name, description)).toBe(expected)
  })
})

describe('catégories', () => {
  it('libellés et validation', () => {
    expect(SHOP_CATEGORIES.at(-1)?.slug).toBe('autre')
    expect(categoryLabel('telephonie')).toBe('Téléphonie')
    expect(categoryLabel('inconnue')).toBe('Autre')
    expect(isShopCategory('epicerie')).toBe(true)
    expect(isShopCategory('drop table')).toBe(false)
  })
})

describe('searchWords', () => {
  it('découpe, ignore les mots trop courts et échappe les jokers', () => {
    expect(searchWords('  lait   1 L candia ')).toEqual(['lait', 'candia'])
    expect(searchWords('100%_pur')).toEqual(['100\\%\\_pur'])
    expect(searchWords('a')).toEqual([])
    expect(searchWords('un deux trois quatre cinq six')).toHaveLength(5)
  })
})
