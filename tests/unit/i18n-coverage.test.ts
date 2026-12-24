import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { AR } from '@/lib/i18n/ar'

/** Montants, distances et durées : sans `t`, l'unité reste en français (« DA »). */
const UNITS = ['formatDzd', 'formatKm', 'formatDuration', 'formatAccuracy']

/** Écrans vus en arabe. L'espace admin est en français seulement. */
function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name)
    if (e.isDirectory()) return e.name === 'admin' ? [] : files(path)
    return /\.tsx?$/.test(e.name) ? [path] : []
  })
}

const missing: string[] = []
const withoutT: string[] = []
for (const path of ['app', 'components', 'hooks', 'lib'].flatMap(files)) {
  const source = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true)
  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node)) {
      const name = node.expression.getText()
      const [first] = node.arguments
      if ((name === 't' || name === 'pageTitle') && first && ts.isStringLiteralLike(first) && first.text && !(first.text in AR)) {
        missing.push(`${path} : ${first.text}`)
      }
      if (path.endsWith('.tsx') && UNITS.includes(name) && node.arguments.length < 2) withoutT.push(`${path} : ${node.getText()}`)
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
}

describe('pages en arabe', () => {
  it('chaque texte affiché a sa traduction', () => expect(missing).toEqual([]))
  it('les unités suivent la langue', () => expect(withoutT).toEqual([]))
})
