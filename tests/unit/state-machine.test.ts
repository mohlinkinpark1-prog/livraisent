import { describe, expect, it } from 'vitest'
import { canTransition, isTerminal } from '@/lib/orders/state-machine'

describe('machine à états des commandes', () => {
  it('pending → accepted seulement par la boutique', () => {
    expect(canTransition('pending', 'accepted', 'boutique')).toBe(true)
    expect(canTransition('pending', 'accepted', 'client')).toBe(false)
    expect(canTransition('pending', 'accepted', 'livreur')).toBe(false)
  })

  it('la boutique peut refuser une commande en attente, avec motif', () => {
    expect(canTransition('pending', 'cancelled', 'boutique')).toBe(true)
  })

  it('la boutique prépare puis marque prête, sans sauter d’étape', () => {
    expect(canTransition('accepted', 'ready', 'boutique')).toBe(true)
    expect(canTransition('pending', 'ready', 'boutique')).toBe(false)
    expect(canTransition('ready', 'assigned', 'boutique')).toBe(false)
  })

  it('le livreur suit son parcours', () => {
    expect(canTransition('ready', 'assigned', 'livreur')).toBe(true)
    expect(canTransition('assigned', 'picked_up', 'livreur')).toBe(true)
    expect(canTransition('picked_up', 'delivered', 'livreur')).toBe(true)
    expect(canTransition('assigned', 'delivered', 'livreur')).toBe(false)
    expect(canTransition('assigned', 'ready', 'livreur')).toBe(true) // course rendue
    expect(canTransition('picked_up', 'ready', 'livreur')).toBe(false)
  })

  it('le client ne peut annuler qu’avant l’acceptation', () => {
    expect(canTransition('pending', 'cancelled', 'client')).toBe(true)
    expect(canTransition('accepted', 'cancelled', 'client')).toBe(false)
  })

  it('livrée est terminale, même pour l’admin', () => {
    expect(isTerminal('delivered')).toBe(true)
    expect(canTransition('delivered', 'cancelled', 'admin')).toBe(false)
    expect(canTransition('picked_up', 'cancelled', 'admin')).toBe(true)
  })
})
