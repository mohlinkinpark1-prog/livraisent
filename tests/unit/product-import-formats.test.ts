// @vitest-environment node
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { detectMapping, parseTable, rankTables, type ImportTable } from '@/lib/shop/import'
import { readImportBytes } from '@/lib/shop/read-file'
import { tablesFromDatabase, type SqlDatabase } from '@/lib/shop/sqlite'

const fixture = (f: string) => new Uint8Array(readFileSync(join(__dirname, '../fixtures/import', f)))

async function best(file: string, readSqlite?: (b: Uint8Array) => Promise<ImportTable[]>) {
  const r = await readImportBytes(file, fixture(file), { sqlite: readSqlite })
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

const names = (r: Awaited<ReturnType<typeof best>>) => r.parsed.items.map((i) => [i.name, i.price_dzd, i.is_available])

describe('anciens tableurs et bases (sans logiciel à installer)', () => {
  const articles = [
    ['Café Bonal 250 g', 260, true],
    ['Pâtes Sosemie', 90, false],
    ['Lait Candia 1 L', 110, true],
  ]
  it.each(['ancien-excel-97.xls', 'libreoffice.ods', 'articles-dbase.dbf'])('%s : prix de vente, pas d’achat', async (file) => {
    const r = await best(file)
    expect(names(r)).toEqual(articles)
  })

  it('Lotus 1-2-3 (.wk3)', async () => {
    // Le fichier d'essai est écrit sans accents (limite de l'outil qui l'a créé).
    const r = await best('lotus.wk3')
    expect(r.parsed.items.map((i) => [i.price_dzd, i.is_available])).toEqual(articles.map(([, p, a]) => [p, a]))
  })

  it('Access 2003 (.mdb) dans une archive .zip : table Articles, pas Clients', async () => {
    const r = await best('sauvegarde-access-2003.zip')
    expect(r.table.name).toBe('gestion-2003.mdb › Articles')
    expect(names(r)).toEqual([
      ['Semoule Mama 1 kg', 130, true],
      ['Huile Fleurial 2 L', 520, false],
      ['Thé Elkef 250 g', 210, true],
    ])
  })

  it('Access 2010 (.accdb) compressé en .gz', async () => {
    const r = await best('gestion-2010.accdb.gz')
    expect(r.table.name).toBe('Articles')
    expect(r.parsed.items).toHaveLength(3)
  })

  it('archive .tar.gz contenant un CSV', async () => {
    const r = await best('sauvegarde.tar.gz')
    expect(names(r)).toEqual([
      ['Café moulu', 350, true],
      ['Pâtes Sosemie', 90, false],
    ])
  })
})

describe('sauvegardes SQL et exports texte', () => {
  it('phpMyAdmin / MySQL : table produits, guillemets échappés, NULL', async () => {
    const r = await best('phpmyadmin-mysql.sql')
    expect(r.table.name).toBe('produits')
    expect(r.parsed.items).toEqual([
      { name: 'Jus Ramy 1 L', price_dzd: 150, is_available: true, description: 'Orange, pomme; mangue' },
      { name: "Biscuit l'Bimo", price_dzd: 45, is_available: false },
      { name: 'Eau Ifri 1,5 L', price_dzd: 40, is_available: true, description: 'Pack "6"' },
    ])
  })

  it('PostgreSQL (COPY … FROM stdin) : prix TTC préféré au HT', async () => {
    const r = await best('pg_dump.sql')
    expect(names(r)).toEqual([
      ['Couscous Sim 1 kg', 179, true],
      ['Café Facto 250 g', 250, false],
      ['Sucre 1 kg', 95, true],
    ])
  })

  it('script SQL Server (INSERT sans INTO, N\'…\', CAST)', async () => {
    const r = await best('sqlserver-script.sql')
    expect(names(r)).toEqual([['Huile Elio 5 L', 1150, true]])
  })

  it('export XML d’un vieux logiciel de gestion', async () => {
    const r = await best('export-logiciel.xml')
    expect(r.table.name).toBe('Article')
    expect(names(r)).toEqual([
      ['Tomate Amor 800 g', 220, true],
      ['Fromage "La Vache" & Co', 180, false],
      ['Levure Saf', 35, true],
    ])
  })

  it('page web avec un tableau', async () => {
    const r = await best('page-web.html')
    expect(names(r)).toEqual([
      ['Pain', 15, undefined],
      ['Croissant', 40, undefined],
    ])
  })
})

describe('bases qu’on ne peut pas ouvrir : on explique comment les exporter', () => {
  const noise = new Uint8Array(4096).map((_, i) => (i * 37) % 256)
  it.each([
    ['ancienne.db', /Paradox/],
    ['GESTION.FDB', /Firebird/],
    ['backup.rar', /RAR/],
  ])('%s', async (file, msg) => {
    const bytes = file.endsWith('.rar') ? new Uint8Array([...new TextEncoder().encode('Rar!'), ...noise]) : noise
    const r = await readImportBytes(file, bytes)
    expect('error' in r && r.error).toMatch(msg)
  })
})
