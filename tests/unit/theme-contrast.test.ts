import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const css = readFileSync('app/globals.css', 'utf8')
const [light, dark] = [...css.matchAll(/:root \{([^}]*)\}/g)].map((m) =>
  Object.fromEntries([...m[1].matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/g)].map((v) => [v[1], v[2]])),
)

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

// WCAG AA : 4,5:1 pour le texte, 3:1 pour le contour d'un champ ou d'un bouton
const TEXT = [
  ...['surface', 'card', 'brand-soft'].flatMap((bg) => [['foreground', bg], ['muted', bg], ['link', bg]]),
  ['accent-ink', 'surface'], ['accent-ink', 'card'], ['accent-ink', 'accent-soft'],
  ['accent-fg', 'accent'], ['accent-fg', 'accent-hover'], ['brand-fg', 'brand'], ['brand-muted', 'brand'],
  ['muted', 'field'],
]
const OUTLINE = [['field-line', 'card'], ['field-line', 'field']]

describe.each([
  ['clair', light],
  ['sombre', { ...light, ...dark }],
])('contrastes du thème %s', (_, theme) => {
  it.each(TEXT)('texte %s sur %s', (a, b) => expect(contrast(theme[a], theme[b])).toBeGreaterThanOrEqual(4.5))
  it.each(OUTLINE)('contour %s sur %s', (a, b) => expect(contrast(theme[a], theme[b])).toBeGreaterThanOrEqual(3))
})
