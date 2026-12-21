import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'

vi.mock('server-only', () => ({}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }))
const rpc = vi.fn()
let claims: { sub: string } | null = { sub: 'u1' }
vi.mock('@/lib/supabase/server', () => ({
  createServerSupabase: async () => ({
    auth: { getClaims: async () => ({ data: claims ? { claims } : null }) },
    rpc,
  }),
}))

const { rateOrder, loadUserCards } = await import('@/app/actions/ratings')
const { formatDeliveries, formatRating, getUserCards } = await import('@/lib/queries/user-cards')
const { PersonCard } = await import('@/components/profile/PersonCard')
const { RateOrderForm } = await import('@/components/ratings/RateOrderForm')

const ORDER = '11111111-1111-4111-8111-111111111111'
const DRIVER = '22222222-2222-4222-8222-222222222222'
const driverCard = {
  id: DRIVER,
  first_name: 'Karim',
  role: 'livreur',
  rating_avg: 4.6,
  rating_count: 12,
  deliveries_count: 30,
  vehicle_type: 'scooter',
}

describe('rateOrder', () => {
  beforeEach(() => {
    claims = { sub: 'u1' }
    rpc.mockReset().mockResolvedValue({ data: {}, error: null })
  })

  it('envoie la note et le commentaire nettoyé', async () => {
    await expect(rateOrder(ORDER, 4, '  Très poli  ')).resolves.toEqual({ ok: true })
    expect(rpc).toHaveBeenCalledWith('rate_order', { p_order_id: ORDER, p_stars: 4, p_comment: 'Très poli' })
  })

  it('un commentaire vide part en null', async () => {
    await rateOrder(ORDER, 5, '   ')
    expect(rpc).toHaveBeenCalledWith('rate_order', { p_order_id: ORDER, p_stars: 5, p_comment: null })
  })

  it('refuse une note hors 1 à 5 sans toucher la base', async () => {
    await expect(rateOrder(ORDER, 0)).resolves.toEqual({ ok: false, error: 'Choisissez une note de 1 à 5 étoiles' })
    await expect(rateOrder(ORDER, 2.5)).resolves.toEqual({ ok: false, error: 'Choisissez une note de 1 à 5 étoiles' })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('exige une connexion', async () => {
    claims = null
    await expect(rateOrder(ORDER, 4)).resolves.toEqual({ ok: false, error: 'Connectez-vous' })
  })

  it('relaie le refus de la base', async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: 'P0001', message: 'Vous avez déjà noté cette commande' } })
    await expect(rateOrder(ORDER, 4)).resolves.toEqual({ ok: false, error: 'Vous avez déjà noté cette commande' })
  })
})

describe('fiches publiques', () => {
  beforeEach(() => rpc.mockReset())

  it('dédoublonne les ids, ignore les vides et convertit la moyenne', async () => {
    rpc.mockResolvedValue({ data: [{ ...driverCard, rating_avg: '4.6' }], error: null })
    const cards = await getUserCards({ rpc } as never, [DRIVER, null, DRIVER, undefined])
    expect(rpc).toHaveBeenCalledWith('get_user_cards', { p_ids: [DRIVER] })
    expect(cards[DRIVER].rating_avg).toBe(4.6)
  })

  it("n'appelle pas la base sans id", async () => {
    await expect(getUserCards({ rpc } as never, [null])).resolves.toEqual({})
    expect(rpc).not.toHaveBeenCalled()
  })

  it('loadUserCards refuse des ids invalides', async () => {
    await expect(loadUserCards(['pas-un-id'])).resolves.toEqual({})
    expect(rpc).not.toHaveBeenCalled()
  })

  it('formate la note et les courses', () => {
    expect(formatRating(driverCard)).toBe('4,6 ★ (12 avis)')
    expect(formatRating({ rating_avg: null, rating_count: 0 })).toBe('Nouveau, pas encore noté')
    expect(formatDeliveries(driverCard)).toBe('30 courses livrées')
    expect(formatDeliveries({ role: 'livreur', deliveries_count: 1 })).toBe('1 course livrée')
    expect(formatDeliveries({ role: 'client', deliveries_count: 3 })).toBe('3 commandes reçues')
  })

  it('affiche prénom, véhicule, note et courses du livreur', () => {
    render(<PersonCard card={driverCard} fallback="Un livreur" />)
    expect(screen.getByText('Karim')).toBeTruthy()
    expect(screen.getByText(/scooter/)).toBeTruthy()
    expect(screen.getByText('4,6 ★ (12 avis) · 30 courses livrées')).toBeTruthy()
  })

  it('affiche un nom par défaut sans fiche', () => {
    render(<PersonCard card={undefined} fallback="Un livreur" />)
    expect(screen.getByText('Un livreur')).toBeTruthy()
  })
})

describe('formulaire de note', () => {
  beforeEach(() => {
    claims = { sub: 'u1' }
    rpc.mockReset().mockResolvedValue({ data: {}, error: null })
  })

  it('demande des étoiles avant d’envoyer', async () => {
    render(<RateOrderForm orderId={ORDER} who="le livreur" existing={null} />)
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer ma note' }))
    expect(screen.getByRole('alert').textContent).toBe('Choisissez une note de 1 à 5 étoiles')
    expect(rpc).not.toHaveBeenCalled()
  })

  it('envoie la note puis affiche le remerciement', async () => {
    render(<RateOrderForm orderId={ORDER} who="le livreur" existing={null} />)
    fireEvent.click(screen.getByRole('radio', { name: '4 étoiles : Bien' }))
    fireEvent.change(screen.getByLabelText('Commentaire (facultatif)'), { target: { value: 'Rapide' } })
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer ma note' }))
    await waitFor(() => expect(screen.getByLabelText('Votre note')).toBeTruthy())
    expect(rpc).toHaveBeenCalledWith('rate_order', { p_order_id: ORDER, p_stars: 4, p_comment: 'Rapide' })
    expect(screen.getByText('« Rapide »')).toBeTruthy()
  })

  it('montre une note déjà laissée', () => {
    render(<RateOrderForm orderId={ORDER} who="le client" existing={{ stars: 5, comment: null }} />)
    expect(screen.getByLabelText('5 sur 5').textContent).toBe('★★★★★')
  })
})
