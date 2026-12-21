// Copie dans public/ les fichiers que le navigateur charge tels quels :
// - le worker de MapLibre (public/maplibre) ;
// - sql.js et son WebAssembly (public/sqljs), chargés seulement quand une boutique
//   importe la base d'un logiciel de caisse (.db).
// Lancé après npm install, avant dev et avant build : les fichiers suivent toujours
// les versions installées.
import { copyFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const root = join(dirname(fileURLToPath(import.meta.url)), '..')

/** `entry` : un fichier de la distribution, d'où l'on déduit son dossier. */
function copy(entry, files, folder) {
  const dist = dirname(require.resolve(entry))
  const target = join(root, 'public', folder)
  mkdirSync(target, { recursive: true })
  for (const f of files) copyFileSync(join(dist, f), join(target, f))
  console.log(`${files.join(', ')} copié(s) dans public/${folder}`)
}

copy('maplibre-gl/dist/maplibre-gl-worker.mjs', ['maplibre-gl-worker.mjs'], 'maplibre')
copy('sql.js/dist/sql-wasm.js', ['sql-wasm.js', 'sql-wasm.wasm'], 'sqljs')
