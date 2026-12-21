// @vitest-environment node
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { detectMapping, parseTable, rankTables, readImportBytes, type ImportTable } from '@/lib/shop/import'
import { tablesFromDatabase, type SqlDatabase } from '@/lib/shop/sqlite'

const fixture = (f: string) => new Uint8Array(readFileSync(join(__dirname, '../fixtures/import', f)))

async function best(file: string, readSqlite?: (b: Uint8Array) => Promise<ImportTable[]>) {
  const r = await readImportBytes(file, fixture(file), readSqlite)
  if ('error' in r) throw new Error(r.error)
  const [table] = rankTables(r.tables)
  return { table, parsed: parseTable(table) }
}

describe('Excel .xlsx', () => {
  it('trouve la bonne feuille, saute le titre et choisit le prix public plutôt que le prix d’achat', async () => {
    const { table, parsed } = await best('catalogue.xlsx')
    expect(table.name).toBe('Stock')
    expect(table.headers).toEqual(['Réf', 'Nom de l’article', 'Prix d’achat', 'Prix public TTC', 'Qté'])
    expect(parsed.errors).toEqual([])
    expect(parsed.items).toEqual([
      { name: 'Huile Elio 5 L', price_dzd: 1150, is_available: true },
      { name: 'Café Bonal 250 g & sucre', price_dzd: 260, is_available: false },
      { name: 'Lait Candia 1 L', price_dzd: 110, is_available: true },
    ])
  })
})

describe('CSV enregistré par Excel en Windows-1252', () => {
  it('garde les accents', async () => {
    const { parsed } = await best('excel-ansi.csv')
    expect(parsed.items).toEqual([
      { name: 'Café moulu', price_dzd: 350, is_available: true },
      { name: 'Pâtes Sosemie', price_dzd: 90, is_available: false },
    ])
  })
})

describe('base NexusPro (.db)', () => {
  const require = createRequire(import.meta.url)
  const initSqlJs = require('sql.js') as () => Promise<{ Database: new (b: Uint8Array) => SqlDatabase }>
  const readSqlite = async (bytes: Uint8Array) => {
    const SQL = await initSqlJs()
    const db = new SQL.Database(bytes)
    try {
      return tablesFromDatabase(db)
    } finally {
      db.close()
    }
  }

  it('prend la table des produits, le prix de vente, le stock, et écarte les produits désactivés', async () => {
    const { table, parsed } = await best('nexus_auto_2026-12-21.db', readSqlite)
    expect(table.name).toBe('produits')
    const m = detectMapping(table)
    expect(table.headers[m.name!]).toBe('designation')
    expect(table.headers[m.price_dzd!]).toBe('prix_vente')
    expect(table.headers[m.is_available!]).toBe('stock_actuel')
    expect(table.headers[m.active!]).toBe('est_actif')
    expect(parsed.items).toEqual([
      { name: 'Câble USB-C 1 m', price_dzd: 600, is_available: true },
      { name: 'Chargeur rapide 20 W', price_dzd: 1800, is_available: false },
      { name: 'Écran iPhone 11 (pièce)', price_dzd: 9500, is_available: true },
    ])
    expect(parsed.errors).toEqual([{ line: 4, name: 'Ancien modèle retiré', reason: 'Produit désactivé dans le logiciel d’origine' }])
  })

  it('refuse proprement une base quand le lecteur n’est pas disponible', async () => {
    const r = await readImportBytes('x.db', fixture('nexus_auto_2026-12-21.db'))
    expect(r).toEqual({ error: 'Base de données non prise en charge ici' })
  })
})

describe('formats refusés avec une explication', () => {
  it('ancien .xls', async () => {
    const r = await readImportBytes('a.xls', new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0, 0]))
    expect('error' in r && r.error).toMatch(/\.xls/)
  })
})
