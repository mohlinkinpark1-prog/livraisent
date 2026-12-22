import { describe, expect, it } from 'vitest'
import { canOpen, homeFor, postLoginPath, ROLE_THEME } from '@/lib/auth/roles'

describe('interfaces par rôle', () => {
  it('chaque rôle a sa page d’accueil', () => {
    expect(homeFor('client')).toBe('/')
    expect(homeFor('boutique')).toBe('/boutique')
    expect(homeFor('livreur')).toBe('/livreur')
    expect(homeFor('admin')).toBe('/admin')
  })

  it('après connexion, « / » mène à l’accueil du rôle', () => {
    expect(postLoginPath('boutique', '/')).toBe('/boutique')
    expect(postLoginPath('livreur', '/')).toBe('/livreur')
    expect(postLoginPath('client', '/')).toBe('/')
  })

  it('garde la page demandée si le rôle y a accès, sinon renvoie à son accueil', () => {
    expect(postLoginPath('client', '/checkout')).toBe('/checkout')
    expect(postLoginPath('client', '/boutique')).toBe('/boutique') // inscription d'une boutique
    expect(postLoginPath('boutique', '/boutique/products?x=1')).toBe('/boutique/products?x=1')
    expect(postLoginPath('boutique', '/livreur')).toBe('/boutique')
    expect(postLoginPath('livreur', '/boutique/settings')).toBe('/livreur')
    expect(postLoginPath('client', '/admin')).toBe('/')
  })

  it('ne confond pas un préfixe avec un autre chemin', () => {
    expect(canOpen('livreur', '/boutiques-du-quartier')).toBe(true)
    expect(canOpen('livreur', '/boutique')).toBe(false)
  })

  it('chaque espace a son menu', () => {
    expect(ROLE_THEME.boutique.links.map((l) => l.href)).toEqual(['/boutique', '/boutique/orders', '/boutique/products', '/boutique/stats', '/boutique/settings'])
    expect(ROLE_THEME.livreur.links.map((l) => l.href)).toEqual(['/livreur', '/livreur/offers', '/livreur/gains', '/livreur/historique', '/classement'])
    expect(ROLE_THEME.client.links.map((l) => l.href)).toEqual(['/', '/envoyer', '/orders', '/classement', '/cart'])
  })
})
