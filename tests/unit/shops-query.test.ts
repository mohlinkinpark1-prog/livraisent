import { describe, expect, it } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { getOpenShops, getShopWithProducts, searchWords } from '@/lib/queries/shops'

type Row = Record<string, unknown>

/** Faux client Supabase : applique les filtres eq() sur des lignes en mémoire. */
function fakeClient(tables: Record<string, Row[]>) {
  return {
    from(table: string) {
      let rows = [...(tables[table] ?? [])]
      const q = {
        select: () => q,
        eq: (col: string, val: unknown) => {
          rows = rows.filter((r) => r[col] === val)
          return q
        },
        ilike: (col: string, pattern: string) => {
          rows = rows.filter((r) => String(r[col]).includes(pattern.replaceAll('%', '')))
          return q
        },
        range: (from: number, to: number) => {
          rows = rows.slice(from, to + 1)
          return q
        },
        order: (col: string) => {
          rows.sort((a, b) => String(a[col]).localeCompare(String(b[col])))
          return q
        },
        maybeSingle: async () => ({ data: rows[0] ?? null, error: null }),
        then: (resolve: (v: { data: Row[]; error: null }) => unknown) => resolve({ data: rows, error: null }),
      }
      return q
    },
  } as unknown as SupabaseClient
}

const shops: Row[] = [
  { id: 's1', name: 'B Ouverte', description: null, address: 'A', is_open: true, is_active: true },
  { id: 's2', name: 'Fermée', description: null, address: 'A', is_open: false, is_active: true },
  { id: 's3', name: 'Désactivée', description: null, address: 'A', is_open: true, is_active: false },
  { id: 's4', name: 'A Ouverte', description: null, address: 'A', is_open: true, is_active: true },
]

describe('getOpenShops', () => {
  it('ne renvoie que les boutiques ouvertes et actives, triées par nom', async () => {
    const result = await getOpenShops(fakeClient({ shops }))
    expect(result.map((s) => s.id)).toEqual(['s4', 's1'])
  })
})

describe('getShopWithProducts', () => {
  const products: Row[] = [
    { id: 'p1', shop_id: 's1', name: 'Pain', description: null, price_dzd: 20, image_url: null, is_available: true },
    { id: 'p2', shop_id: 's1', name: 'Lait', description: null, price_dzd: 120, image_url: null, is_available: false },
    { id: 'p3', shop_id: 's4', name: 'Café', description: null, price_dzd: 300, image_url: null, is_available: true },
  ]

  it('renvoie la boutique et ses produits disponibles', async () => {
    const result = await getShopWithProducts('s1', fakeClient({ shops, products }))
    expect(result?.shop.id).toBe('s1')
    expect(result?.products.map((p) => p.id)).toEqual(['p1'])
  })

  it('s’arrête à 60 produits et dit qu’il en reste', async () => {
    const many = Array.from({ length: 70 }, (_, i) => ({ ...products[0], id: `m${i}`, name: `P${String(i).padStart(2, '0')}`, search_name: `p${i}` }))
    const start = await getShopWithProducts('s1', fakeClient({ shops, products: many }))
    expect([start?.products.length, start?.hasMore]).toEqual([60, true])
    const all = await getShopWithProducts('s1', fakeClient({ shops, products: many }), { limit: 120 })
    expect([all?.products.length, all?.hasMore]).toEqual([70, false])
    const one = await getShopWithProducts('s1', fakeClient({ shops, products: many }), { query: 'P69' })
    expect(one?.products.map((p) => p.id)).toEqual(['m69'])
  })

  it('renvoie null pour une boutique désactivée ou inconnue', async () => {
    expect(await getShopWithProducts('s3', fakeClient({ shops, products }))).toBeNull()
    expect(await getShopWithProducts('zzz', fakeClient({ shops, products }))).toBeNull()
  })
})

describe('searchWords', () => {
  it('ignore les accents latins et les majuscules', () => {
    expect(searchWords('CAFÉ  Moulu Œuf')).toEqual(['cafe', 'moulu', 'oeuf'])
  })
  it('ne touche pas aux lettres arabes', () => {
    expect(searchWords('أرز')).toEqual(['أرز'.normalize('NFC')])
  })
  it('échappe les jokers', () => expect(searchWords('50%')).toEqual(['50\\%']))
})
