export type CartLine = { productId: string; shopId: string; name: string; priceDzd: number; quantity: number }
export type Cart = { shopId: string; shopName: string; lines: CartLine[] }

const STORAGE_KEY = 'livraisent.cart'
const MAX_QUANTITY = 99

function clampQuantity(q: number): number {
  return Math.min(MAX_QUANTITY, Math.max(0, Math.floor(q)))
}

/**
 * Ajoute une ligne. Un panier ne contient qu'une boutique : un produit d'une
 * autre boutique remplace le panier (replaced = true, l'UI prévient le client).
 */
export function addToCart(cart: Cart | null, line: CartLine, shopName: string): { cart: Cart; replaced: boolean } {
  if (!cart || cart.shopId !== line.shopId) {
    return {
      cart: { shopId: line.shopId, shopName, lines: [{ ...line, quantity: clampQuantity(line.quantity) || 1 }] },
      replaced: Boolean(cart && cart.lines.length > 0),
    }
  }
  const existing = cart.lines.find((l) => l.productId === line.productId)
  const lines = existing
    ? cart.lines.map((l) =>
        l.productId === line.productId ? { ...l, quantity: clampQuantity(l.quantity + line.quantity) } : l,
      )
    : [...cart.lines, { ...line, quantity: clampQuantity(line.quantity) || 1 }]
  return { cart: { ...cart, lines }, replaced: false }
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
    typeof c.shopId === 'string' && typeof c.shopName === 'string' &&
    Array.isArray(c.lines) && c.lines.every(isCartLine)
  )
}

export function loadCart(): Cart | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    return isCart(parsed) ? parsed : null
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
