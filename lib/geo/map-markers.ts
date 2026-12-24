import type { LatLng } from '@/lib/types'

export type MarkerIcon = 'shop' | 'home' | 'driver' | 'me'

export type MapMarker = LatLng & {
  /** Identité stable : le repère se déplace au lieu d'être recréé. */
  id?: string
  /** Nom lu par les lecteurs d'écran, et montré au toucher. */
  label: string
  /** Épingle simple de cette couleur, sans icône. */
  color?: string
  icon?: MarkerIcon
  /** Petit texte toujours visible au-dessus de l'icône. */
  caption?: string
  /** Pastille de prix (carte des courses). */
  price?: string
  selected?: boolean
  onSelect?: () => void
}

// Tracés Lucide (ISC), en texte : les repères MapLibre sont hors de React.
const PATHS: Record<Exclude<MarkerIcon, 'me'>, string> = {
  shop: '<path d="M3 9l1.5-5h15L21 9M4.500 11.500V20h15v-8.500M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0M9.500 20v-5h5v5"/>',
  home: '<path d="M3 11l9-8 9 8M5 9.500V21h14V9.500M10 21v-6h4v6"/>',
  driver: '<circle cx="5.500" cy="17.500" r="3.500"/><circle cx="18.500" cy="17.500" r="3.500"/><path d="M15 6h2l2 11.500M5.500 17.500L9 10h8.500M12 17.500L9 10"/>',
}
const svg = (icon: keyof typeof PATHS) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${PATHS[icon]}</svg>`

/** Contenu d'un repère. Le nom vient des utilisateurs : toujours posé en texte, jamais en HTML. */
export function createMarkerElement(m: MapMarker): HTMLElement {
  const root = document.createElement('div')
  if (m.price !== undefined) {
    const button = document.createElement('button')
    button.type = 'button'
    root.append(button)
  } else if (m.icon) {
    root.className = `map-marker map-marker-${m.icon}`
    if (m.icon === 'driver') {
      const arrow = document.createElement('span')
      arrow.className = 'map-marker-heading'
      arrow.hidden = true
      root.append(arrow)
    }
    const disc = document.createElement('span')
    disc.className = 'map-marker-disc'
    if (m.icon !== 'me') disc.innerHTML = svg(m.icon)
    root.append(disc)
    if (m.caption) {
      const caption = document.createElement('span')
      caption.className = 'map-marker-caption'
      caption.dir = 'auto'
      caption.textContent = m.caption
      root.append(caption)
    }
  }
  updateMarkerElement(root, m)
  return root
}

/** Ce qui change sans recréer le repère (le bouton garde le focus du clavier). */
export function updateMarkerElement(root: HTMLElement, m: MapMarker) {
  root.setAttribute('aria-label', m.label)
  const button = root.querySelector('button')
  if (!button || m.price === undefined) return
  button.className = 'map-price'
  button.textContent = m.price
  button.setAttribute('aria-label', m.label)
  button.setAttribute('aria-pressed', String(Boolean(m.selected)))
  button.onclick = () => m.onSelect?.()
  root.style.zIndex = m.selected ? '2' : '1'
}

/** Repère à recréer si l'un de ces éléments change. */
export function markerShape(m: MapMarker): string {
  return [m.icon, m.color, m.caption, m.price !== undefined, m.icon || m.price !== undefined ? '' : m.label].join('|')
}
