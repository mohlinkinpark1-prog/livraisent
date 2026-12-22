// @vitest-environment node
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { page } from '@/site/page.mjs'
import { TEXTES } from '@/site/textes.mjs'

const adresses = { fichiers: '/decouvrir/', app: '', pages: { fr: '/decouvrir', ar: '/decouvrir/ar' }, site: 'https://exemple.dz' }

/** Forme des textes : clés et longueurs de listes, sans le contenu. */
function forme(x: unknown): unknown {
  if (Array.isArray(x)) return x.map(forme)
  if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, forme(v)]))
  return typeof x
}

describe('site de présentation', () => {
  it('a la même structure en français et en arabe', () => {
    expect(forme(TEXTES.ar)).toEqual(forme(TEXTES.fr))
  })

  it.each(['fr', 'ar'] as const)('page %s : langue, sens et fichiers présents', (langue) => {
    const html = page(langue, adresses)
    expect(html).toContain(`<html lang="${langue}" dir="${langue === 'ar' ? 'rtl' : 'ltr'}">`)
    expect(html).not.toContain('undefined')
    const fichiers = [...html.matchAll(/(?:src|poster|href)="\/decouvrir\/([^"]+)"|url\(\/decouvrir\/([^)]+)\)/g)]
      .map((m) => m[1] ?? m[2])
      .filter((x) => x.includes('.'))
    expect(fichiers).toContain('wassalli.apk')
    for (const f of fichiers) expect(existsSync(join(process.cwd(), 'public/decouvrir', f)), f).toBe(true)
  })

  it('chaque lien du menu mène à une section', () => {
    const html = page('fr', adresses)
    for (const [ancre] of TEXTES.fr.menu) expect(html).toContain(`id="${ancre.slice(1)}"`)
  })
})
