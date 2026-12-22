// Fabrique le site de présentation (public/decouvrir/fr.html et ar.html) à partir de site/.
// Lancé avant dev et avant build. Adresses publiques : /decouvrir et /decouvrir/ar (next.config.ts).
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { page } from '../site/page.mjs'

const dossier = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'decouvrir')
const adresses = {
  fichiers: '/decouvrir/',
  app: '',
  pages: { fr: '/decouvrir', ar: '/decouvrir/ar' },
  site: 'https://wassalli-dz.vercel.app',
}

mkdirSync(dossier, { recursive: true })
for (const langue of ['fr', 'ar']) writeFileSync(join(dossier, `${langue}.html`), page(langue, adresses))
console.log('Site de présentation : public/decouvrir/fr.html et ar.html')
