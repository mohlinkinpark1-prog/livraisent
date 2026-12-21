/**
 * Lecture d'un export XML quelconque : on cherche l'élément répété qui ressemble
 * à une fiche (ex. <article>, <produit>, <Item>, <row>) et on prend ses
 * attributs et ses sous-éléments simples comme colonnes.
 */

import type { ImportTable } from './import'

const MAX_ROWS = 5000

function unescapeXml(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e: string) => {
      if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1)))
      return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[e.toLowerCase()] ?? ''
    })
}

function attributes(attrs: string): [string, string][] {
  return [...attrs.matchAll(/([\w:.-]+)\s*=\s*("([^"]*)"|'([^']*)')/g)]
    .filter((m) => !m[1].startsWith('xmlns'))
    .map((m) => [m[1].replace(/^.*:/, ''), unescapeXml(m[3] ?? m[4] ?? '')])
}

/** Sous-éléments qui ne contiennent que du texte : <nom>Café</nom>, <prix/>. */
function simpleChildren(body: string): [string, string][] {
  const out: [string, string][] = []
  for (const m of body.matchAll(/<([\w:.-]+)\b([^>]*?)(?:\/>|>([^<]*(?:<!\[CDATA\[[\s\S]*?\]\]>[^<]*)*)<\/\1\s*>)/g)) {
    out.push([m[1].replace(/^.*:/, ''), unescapeXml((m[3] ?? '').trim())])
  }
  return out
}

export function looksLikeXml(text: string): boolean {
  return /^\s*(<\?xml|<[\w:-]+[\s>])/.test(text) && !/^\s*<(!doctype\s+html|html)\b/i.test(text)
}

export function xmlTables(xml: string): ImportTable[] {
  const clean = xml.replace(/<!--[\s\S]*?-->/g, '').replace(/<\?[\s\S]*?\?>/g, '')
  const counts = new Map<string, number>()
  for (const m of clean.matchAll(/<([\w:.-]+)[\s/>]/g)) counts.set(m[1], (counts.get(m[1]) ?? 0) + 1)

  const tables: ImportTable[] = []
  for (const [tag, n] of [...counts.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 12)) {
    const esc = tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const re = new RegExp(`<${esc}\\b([^>]*?)(?:\\/>|>([\\s\\S]*?)<\\/${esc}\\s*>)`, 'g')
    const headers: string[] = []
    const records: Map<string, string>[] = []
    for (const m of clean.matchAll(re)) {
      if (records.length >= Math.min(n, MAX_ROWS)) break
      const fields = [...attributes(m[1]), ...simpleChildren(m[2] ?? '')]
      if (fields.length < 2) continue
      const rec = new Map<string, string>()
      for (const [k, v] of fields) {
        if (rec.has(k)) continue
        rec.set(k, v)
        if (!headers.includes(k)) headers.push(k)
      }
      records.push(rec)
    }
    if (records.length >= 1 && headers.length >= 2) {
      tables.push({
        name: tag.replace(/^.*:/, ''),
        headers,
        rows: records.map((r, i) => ({ line: i + 1, cells: headers.map((h) => r.get(h) ?? '') })),
      })
    }
  }
  return tables
}
