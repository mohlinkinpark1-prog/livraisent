import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

vi.mock('server-only', () => ({}))
const notifyLater = vi.fn()
vi.mock('@/lib/notifications/later', () => ({ notifyLater }))
const rpc = vi.fn()
let claims: { sub: string } | null = { sub: 'u1' }
vi.mock('@/lib/supabase/server', () => ({
  createServerSupabase: async () => ({
    auth: { getClaims: async () => ({ data: claims ? { claims } : null }) },
    rpc,
  }),
}))

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
const { createErrand } = await import('@/lib/orders/create-errand')
const { cancelOrder } = await import('@/app/actions/cancel-order')
const { OrderTimeline } = await import('@/components/orders/OrderTimeline')

const valid = {
  pickup: { address: 'Cité 200 logements, Ghazaouet', lat: 35.09, lng: -1.86 },
  dropoff: { address: 'Sidi Amar', lat: 35.08, lng: -1.8 },
  description: 'Un sac de vêtements',
  deliveryFeeDzd: 300,
  pickupPhone: '0555123456',
  recipientPhone: '0666123456',
}

describe('createErrand', () => {
  beforeEach(() => {
    claims = { sub: 'u1' }
    rpc.mockReset().mockResolvedValue({ data: { id: 'e1' }, error: null })
    notifyLater.mockReset()
  })

  it('transmet le budget d’achat', async () => {
    await createErrand({ ...valid, purchaseBudgetDzd: 1500 })
    expect(rpc).toHaveBeenCalledWith('create_errand', expect.objectContaining({ p_purchase_budget_dzd: 1500 }))
  })

  it('course programmée : transmet l’heure, pas de notification immédiate', async () => {
    await createErrand({ ...valid, scheduledFor: '2026-12-21T18:30:00.000Z' })
    expect(rpc).toHaveBeenCalledWith('create_errand', expect.objectContaining({ p_scheduled_for: '2026-12-21T18:30:00.000Z' }))
    expect(notifyLater).not.toHaveBeenCalled()
  })

  it('crée la livraison et prévient les livreurs', async () => {
    expect(await createErrand(valid)).toEqual({ orderId: 'e1' })
    expect(rpc).toHaveBeenCalledWith('create_errand', {
      p_pickup_address: valid.pickup.address,
      p_pickup_lat: 35.09,
      p_pickup_lng: -1.86,
      p_address: 'Sidi Amar',
      p_lat: 35.08,
      p_lng: -1.8,
      p_description: 'Un sac de vêtements',
      p_delivery_fee_dzd: 300,
      p_pickup_phone: '0555123456',
      p_recipient_phone: '0666123456',
      p_notes: null,
      p_purchase_budget_dzd: null,
      p_scheduled_for: null,
    })
    expect(notifyLater).toHaveBeenCalledWith('ready', 'e1')
  })

  it('refuse sans description, sans connexion ou avec un téléphone invalide', async () => {
    expect(await createErrand({ ...valid, description: ' ' })).toEqual({ error: 'Décrivez ce qu’il faut livrer' })
    expect(await createErrand({ ...valid, recipientPhone: '123' })).toEqual({ error: 'Téléphone du destinataire obligatoire (ex. 0555123456)' })
    expect(await createErrand({ ...valid, recipientPhone: '' })).toEqual({ error: 'Téléphone du destinataire obligatoire (ex. 0555123456)' })
    expect(await createErrand({ ...valid, pickupPhone: ' ' })).toEqual({ error: 'Téléphone au départ obligatoire (ex. 0555123456)' })
    claims = null
    expect(await createErrand(valid)).toEqual({ error: 'Connectez-vous pour envoyer un colis' })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('transmet les erreurs métier de la base', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'P0001', message: 'Prix de livraison entre 100 et 3000 DA' } })
    expect(await createErrand(valid)).toEqual({ error: 'Prix de livraison entre 100 et 3000 DA' })
  })

  it('annule via la base', async () => {
    const id = '00000000-0000-4000-8000-000000000001'
    expect(await cancelOrder(id, 'errand')).toEqual({})
    expect(rpc).toHaveBeenCalledWith('customer_cancel_errand', { p_order_id: id })
    expect(notifyLater).not.toHaveBeenCalledWith('client_cancelled', id)
    expect(await cancelOrder(id, 'shop')).toEqual({})
    expect(rpc).toHaveBeenLastCalledWith('customer_cancel_order', { p_order_id: id })
    expect(notifyLater).toHaveBeenCalledWith('client_cancelled', id)
    expect(await cancelOrder('pas-un-id', 'shop')).toEqual({ error: 'Commande introuvable' })
  })
})

describe('frise d’une livraison libre', () => {
  it('n’a pas d’étape boutique', () => {
    render(<OrderTimeline status="assigned" kind="errand" />)
    expect(screen.queryByText('Acceptée par la boutique')).toBeNull()
    expect(screen.getByText('Recherche d’un livreur')).toHaveClass('done')
    expect(screen.getByText('Livreur en route vers le départ').closest('li')).toHaveAttribute('aria-current', 'step')
  })
})
