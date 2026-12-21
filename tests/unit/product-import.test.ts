import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseAvailable, parseImportFile, parsePrice, productKey, toCsv, toJson } from '@/lib/shop/import'

describe('lecture des prix', () => {
  it('accepte les écritures courantes', () => {
    expect(parsePrice('1 200 DA')).toBe(1200)
    expect(parsePrice('1200,00')).toBe(1200)
    expect(parsePrice('1.200')).toBe(1200)
    expect(parsePrice('350 دج')).toBe(350)
    expect(parsePrice(99.6)).toBe(100)
    expect(parsePrice('gratuit')).toBeNull()
    expect(parsePrice('0')).toBeNull()
    expect(parsePrice('')).toBeNull()
  })
})

describe('disponibilité', () => {
  it('oui, non, vide', () => {
    expect(parseAvailable('Oui')).toBe(true)
    expect(parseAvailable('rupture')).toBe(false)
    expect(parseAvailable('لا')).toBe(false)
    expect(parseAvailable('')).toBeUndefined()
  })
})

describe('import CSV', () => {
  it('tableur Excel français (point-virgule, guillemets, accents)', () => {
    const csv = '\ufeffDésignation;Prix (DA);Description;En stock\r\n"Café; moulu";"1 200";"Paquet ""250 g""";oui\r\nSucre;120;;non\r\n'
    const r = parseImportFile('catalogue.csv', csv)
    expect(r.errors).toEqual([])
    expect(r.items).toEqual([
      { name: 'Café; moulu', price_dzd: 1200, description: 'Paquet "250 g"', is_available: true },
      { name: 'Sucre', price_dzd: 120, is_available: false },
    ])
  })

  it('virgule, colonnes en anglais, lignes fautives et doublons signalés', () => {
    const csv = 'name,price\nPain,20\n,30\nLait,abc\nPAIN ,25\n'
    const r = parseImportFile('x.csv', csv)
    expect(r.items).toEqual([{ name: 'Pain', price_dzd: 20 }])
    expect(r.errors.map((e) => [e.line, e.reason])).toEqual([
      [3, 'Nom manquant'],
      [4, 'Prix manquant ou illisible'],
      [5, 'Déjà présent plus haut dans le fichier'],
    ])
  })

  it('refuse un fichier sans colonnes nom et prix', () => {
    const r = parseImportFile('x.csv', 'a;b\n1;2\n')
    expect(r.items).toEqual([])
    expect(r.errors[0].reason).toMatch(/nom/)
  })
})

describe('export NexusPro', () => {
  it('lit l’inventaire CSV de NexusPro (prix de vente, stock en quantité)', () => {
    const csv = '\ufeff"Référence";"Code-barre";"Désignation";"Catégorie";"Prix achat";"Prix vente";"Stock";"Unité";"Type";"Valeur achat"\n' +
      '"ACC-001";"6130000000017";"Câble USB-C 1 m";"Accessoires";"250";"600";"12";"U";"Vente caisse";"3000.00"\n' +
      '"ACC-002";"";"Chargeur 20 W";"Accessoires";"900";"1800";"0";"U";"Vente caisse";"0.00"\n'
    const r = parseImportFile('inventaire-nexus-2026-12-21.csv', csv)
    expect(r.errors).toEqual([])
    expect(r.items).toEqual([
      { name: 'Câble USB-C 1 m', price_dzd: 600, is_available: true },
      { name: 'Chargeur 20 W', price_dzd: 1800, is_available: false },
    ])
  })
})

describe('sauvegarde', () => {
  const products = [
    { name: 'Café; moulu', description: 'Paquet "250 g"', price_dzd: 1200, is_available: true, image_url: null },
    { name: 'Sucre', description: null, price_dzd: 120, is_available: false, image_url: 'https://x.supabase.co/storage/v1/object/public/products/s/1.jpg' },
  ]

  it('le CSV exporté se réimporte à l’identique', () => {
    const r = parseImportFile('produits.csv', toCsv(products))
    expect(r.errors).toEqual([])
    expect(r.items).toEqual([
      { name: 'Café; moulu', price_dzd: 1200, description: 'Paquet "250 g"', is_available: true },
      { name: 'Sucre', price_dzd: 120, is_available: false, image_url: products[1].image_url },
    ])
  })

  it('le JSON exporté se réimporte à l’identique', () => {
    const r = parseImportFile('produits.json', toJson('Ma boutique', products, '2026-12-21T00:00:00Z'))
    expect(r.items.map((i) => i.name)).toEqual(['Café; moulu', 'Sucre'])
    expect(r.items[1].is_available).toBe(false)
  })

  it('JSON d’un autre logiciel (liste simple, clés en arabe)', () => {
    const r = parseImportFile('a.json', JSON.stringify([{ 'الاسم': 'خبز', 'السعر': '15' }]))
    expect(r.items).toEqual([{ name: 'خبز', price_dzd: 15 }])
  })

  it('même clé de nom que la base', () => {
    expect(productKey('  Café   MOULU ')).toBe(productKey('cafe moulu'))
  })
})

describe('adaptation automatique', () => {
  it('fichier sans ligne d’en-tête : nom et prix devinés d’après le contenu', () => {
    const r = parseImportFile('x.csv', 'REF-01;Pain de mie complet;120\nREF-02;Lait Candia 1 L;110\nREF-03;Huile 5 L;1150\n')
    expect(r.items).toEqual([
      { name: 'Pain de mie complet', price_dzd: 120 },
      { name: 'Lait Candia 1 L', price_dzd: 110 },
      { name: 'Huile 5 L', price_dzd: 1150 },
    ])
  })

  it('en-têtes inhabituels, titre au-dessus, code-barre écarté', () => {
    const csv = 'Mon inventaire\n\nCode barre,Article,PV,Qte en stock\n6130000000017,Biscuit Bimo,"45,00",3\n6130000000024,Jus Ramy 1L,"150,00",0\n'
    const r = parseImportFile('x.csv', csv)
    expect(r.items).toEqual([
      { name: 'Biscuit Bimo', price_dzd: 45, is_available: true },
      { name: 'Jus Ramy 1L', price_dzd: 150, is_available: false },
    ])
  })

  it('en-têtes arabes avec article (السعر، اسم المنتج)', () => {
    const r = parseImportFile('x.csv', 'اسم المنتج;سعر الشراء;سعر البيع\nخبز;10;15\n')
    expect(r.items).toEqual([{ name: 'خبز', price_dzd: 15 }])
  })

  it('le fichier d’essai NexusPro donne 21 produits', () => {
    const csv = readFileSync(join(__dirname, '../fixtures/import/inventaire-nexus.csv'), 'utf8')
    const r = parseImportFile('inventaire-nexus-2026-12-21.csv', csv)
    expect(r.items).toHaveLength(21)
    expect(r.errors.map((e) => e.reason)).toEqual(['Déjà présent plus haut dans le fichier', 'Prix manquant ou illisible'])
  })
})
