export type CartLine = { productId: string; shopId: string; name: string; priceDzd: number; quantity: number }
/** Panier multi-boutiques : les lignes de chaque boutique deviendront une commande à part. */
export type Cart = { shops: Record<string, string>; lines: CartLine[] }
export type CartGroup = { shopId: string; shopName: string; lines: CartLine[]; subtotalDzd: number }

const STORAGE_KEY = 'livraisent.cart'
const MAX_QUANTITY = 99
/** Au-delà, la commande devient difficile à suivre (une livraison par boutique). */
export const MAX_SHOPS = 3

function clampQuantity(q: number): number {
  return Math.min(MAX_QUANTITY, Math.max(0, Math.floor(q)))
}

/**
 * Ajoute une ligne. Le panier peut mélanger jusqu'à MAX_SHOPS boutiques ;
 * au-delà, le panier n'est pas modifié et tooManyShops = true.
 */
export function addToCart(cart: Cart | null, line: CartLine, shopName: string): { cart: Cart; tooManyShops: boolean } {
  const base: Cart = cart ?? { shops: {}, lines: [] }
  const shopIds = new Set(base.lines.map((l) => l.shopId))
  if (!shopIds.has(line.shopId) && shopIds.size >= MAX_SHOPS) return { cart: base, tooManyShops: true }
  const shops = { ...base.shops, [line.shopId]: shopName }
  const existing = base.lines.find((l) => l.productId === line.productId)
  const lines = existing
    ? base.lines.map((l) => (l.productId === line.productId ? { ...l, quantity: clampQuantity(l.quantity + line.quantity) } : l))
    : [...base.lines, { ...line, quantity: clampQuantity(line.quantity) || 1 }]
  return { cart: { shops, lines }, tooManyShops: false }
}

/** Lignes regroupées par boutique, dans l'ordre d'ajout. */
export function cartGroups(cart: Cart | null): CartGroup[] {
  if (!cart) return []
  const groups: CartGroup[] = []
  for (const l of cart.lines) {
    let g = groups.find((x) => x.shopId === l.shopId)
    if (!g) {
      g = { shopId: l.shopId, shopName: cart.shops[l.shopId] ?? '', lines: [], subtotalDzd: 0 }
      groups.push(g)
    }
    g.lines.push(l)
    g.subtotalDzd += l.priceDzd * l.quantity
  }
  return groups
}

/** Retire les lignes d'une boutique (commande passée). */
export function removeShop(cart: Cart, shopId: string): Cart {
  const shops = { ...cart.shops }
  delete shops[shopId]
  return { shops, lines: cart.lines.filter((l) => l.shopId !== shopId) }
}

/** Change la quantité d'une ligne ; 0 la retire. */
export function setQuantity(cart: Cart, productId: string, quantity: number): Cart {
  const q = clampQuantity(quantity)
  const lines =
    q === 0
      ? cart.lines.filter((l) => l.productId !== productId)
      : cart.lines.map((l) => (l.productId === productId ? { ...l, quantity: q } : l))
  return { ...cart, lines }
}

/** Sous-total en dinars (indicatif : le serveur recalcule avec les prix en base). */
export function cartTotal(cart: Cart | null): number {
  return cart ? cart.lines.reduce((sum, l) => sum + l.priceDzd * l.quantity, 0) : 0
}

export function cartCount(cart: Cart | null): number {
  return cart ? cart.lines.reduce((sum, l) => sum + l.quantity, 0) : 0
}

function isCartLine(v: unknown): v is CartLine {
  const l = v as CartLine
  return (
    typeof l === 'object' && l !== null &&
    typeof l.productId === 'string' && typeof l.shopId === 'string' && typeof l.name === 'string' &&
    Number.isInteger(l.priceDzd) && Number.isInteger(l.quantity) && l.quantity > 0
  )
}

function isCart(v: unknown): v is Cart {
  const c = v as Cart
  return (
    typeof c === 'object' && c !== null &&
    typeof c.shops === 'object' && c.shops !== null &&
    Array.isArray(c.lines) && c.lines.every(isCartLine)
  )
}

/** Ancien format (une seule boutique) : { shopId, shopName, lines }. */
function fromLegacy(v: unknown): Cart | null {
  const c = v as { shopId?: unknown; shopName?: unknown; lines?: unknown }
  if (typeof c !== 'object' || c === null || typeof c.shopId !== 'string' || typeof c.shopName !== 'string') return null
  if (!Array.isArray(c.lines) || !c.lines.every(isCartLine)) return null
  return { shops: { [c.shopId]: c.shopName }, lines: c.lines }
}

export function loadCart(): Cart | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    return isCart(parsed) ? parsed : fromLegacy(parsed)
  } catch {
    return null
  }
}

export function saveCart(cart: Cart | null): void {
  if (typeof window === 'undefined') return
  try {
    if (!cart || cart.lines.length === 0) window.localStorage.removeItem(STORAGE_KEY)
    else window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cart))
  } catch {
    // stockage plein ou interdit (navigation privée) : le panier reste en mémoire
  }
  listeners.forEach((l) => l())
}

// --- Abonnement pour les composants React (useCart) -------------------------
const listeners = new Set<() => void>()

export function subscribeCart(listener: () => void): () => void {
  listeners.add(listener)
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) listener() // autre onglet
  }
  if (typeof window !== 'undefined') window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    if (typeof window !== 'undefined') window.removeEventListener('storage', onStorage)
  }
}
