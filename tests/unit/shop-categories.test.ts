import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { AR } from '@/lib/i18n/ar'
import { CATEGORY_SLUGS, categoryLabel, guessCategory, isShopCategory, SHOP_CATEGORIES } from '@/lib/shop/categories'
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
    ['Parapharmacie Sana', null, 'pharmacie'],
    ['Parfumerie Yasmine', null, 'beaute'],
    ['Pâtisserie Lina', 'Gâteaux', 'patisserie'],
    ['Poissonnerie du port', null, 'poissonnerie'],
    ['Quincaillerie Amar', null, 'quincaillerie'],
    ['Accessoires auto Said', 'Pièces auto', 'pieces-auto'],
    ['Café de la gare', null, 'cafe'],
    ['Alimentation générale', 'Café, lait, sucre', 'epicerie'],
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
  it('la base accepte exactement les mêmes types', () => {
    const file = readdirSync('supabase/migrations').filter((f) => readFileSync(`supabase/migrations/${f}`, 'utf8').includes('shops_category_check check')).at(-1)!
    const list = readFileSync(`supabase/migrations/${file}`, 'utf8').split('shops_category_check check')[1]
    expect([...list.matchAll(/'([a-z-]+)'/g)].map((m) => m[1]).sort()).toEqual([...CATEGORY_SLUGS].sort())
  })
  it('chaque type a un nom arabe', () => {
    for (const c of SHOP_CATEGORIES) expect(AR[c.label], c.label).toBeTruthy()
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
