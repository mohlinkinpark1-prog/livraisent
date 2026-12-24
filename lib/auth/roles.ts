import type { Role } from '@/lib/types'

/** Page d'accueil de chaque rôle : on y arrive après la connexion. */
export const ROLE_HOME: Record<Role, string> = {
  client: '/',
  boutique: '/boutique',
  livreur: '/livreur',
  admin: '/admin',
}

/** Nom de chaque rôle dans l'espace admin. */
export const ROLE_NAMES: Record<Role, string> = {
  client: 'Client',
  boutique: 'Boutique',
  livreur: 'Livreur',
  admin: 'Admin',
}

/** Espaces réservés, et les rôles qui peuvent y entrer (un client y entre pour s'inscrire). */
const SPACES: Array<{ prefix: string; roles: Role[] }> = [
  { prefix: '/boutique', roles: ['client', 'boutique', 'admin'] },
  { prefix: '/livreur', roles: ['client', 'livreur', 'admin'] },
  { prefix: '/admin', roles: ['admin'] },
]

function inPrefix(path: string, prefix: string): boolean {
  const pathname = path.split(/[?#]/)[0]
  return pathname === prefix || pathname.startsWith(`${prefix}/`)
}

export function homeFor(role: Role): string {
  return ROLE_HOME[role]
}

/** Le rôle peut-il ouvrir ce chemin interne ? */
export function canOpen(role: Role, path: string): boolean {
  const space = SPACES.find((s) => inPrefix(path, s.prefix))
  return !space || space.roles.includes(role)
}

/**
 * Où envoyer quelqu'un qui vient de se connecter : la page demandée si son rôle
 * y a accès, sinon la page d'accueil de son rôle. L'accueil public « / » est
 * remplacé par l'accueil du rôle (une boutique arrive sur son tableau de bord).
 */
export function postLoginPath(role: Role, next: string): string {
  const pathname = next.split(/[?#]/)[0]
  if (pathname === '/' || !canOpen(role, next)) return homeFor(role)
  return next
}

/** `short` : libellé de l'onglet du bas sur mobile, quand `label` est trop long. */
export type NavLink = { href: string; label: string; short?: string }

/** Menu et nom de l'espace ; les couleurs (règle 60-30-10) sont dans app/globals.css. */
export type RoleTheme = {
  /** Nom de l'espace affiché à côté du logo. */
  label: string | null
  links: NavLink[]
}

export const ROLE_THEME: Record<Role | 'visitor', RoleTheme> = {
  visitor: {
    label: null,
    links: [
      { href: '/', label: 'Boutiques' },
      { href: '/envoyer', label: 'Envoyer un colis', short: 'Colis' },
    ],
  },
  client: {
    label: null,
    links: [
      { href: '/', label: 'Boutiques' },
      { href: '/envoyer', label: 'Envoyer un colis', short: 'Colis' },
      { href: '/orders', label: 'Mes commandes', short: 'Commandes' },
      { href: '/classement', label: 'Livreurs' },
      { href: '/cart', label: 'Panier' },
    ],
  },
  boutique: {
    label: 'Espace boutique',
    links: [
      { href: '/boutique', label: 'Tableau de bord', short: 'Accueil' },
      { href: '/boutique/orders', label: 'Commandes' },
      { href: '/boutique/products', label: 'Produits' },
      { href: '/boutique/stats', label: 'Stats' },
      { href: '/boutique/settings', label: 'Réglages' },
    ],
  },
  livreur: {
    label: 'Espace livreur',
    links: [
      { href: '/livreur', label: 'Mon espace' },
      { href: '/livreur/offers', label: 'Courses' },
      { href: '/livreur/gains', label: 'Gains' },
      { href: '/livreur/historique', label: 'Historique' },
      { href: '/classement', label: 'Classement' },
    ],
  },
  admin: {
    label: 'Administration',
    links: [
      { href: '/admin', label: 'Tableau de bord', short: 'Accueil' },
      { href: '/admin/comptes', label: 'Comptes' },
      { href: '/admin/messages', label: 'Messages' },
      { href: '/admin/points', label: 'Points' },
      { href: '/admin/stats', label: 'Statistiques', short: 'Stats' },
    ],
  },
}
