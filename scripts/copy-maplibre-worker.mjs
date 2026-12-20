// Copie le worker de MapLibre dans public/maplibre (servi tel quel par Next).
// Lancé après npm install, avant dev et avant build : le fichier suit toujours
// la version installée de maplibre-gl.
import { copyFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const dist = join(dirname(require.resolve('maplibre-gl/package.json')), 'dist')
const target = join(root, 'public', 'maplibre')

mkdirSync(target, { recursive: true })
copyFileSync(join(dist, 'maplibre-gl-worker.mjs'), join(target, 'maplibre-gl-worker.mjs'))
console.log('maplibre-gl-worker.mjs copié dans public/maplibre')
