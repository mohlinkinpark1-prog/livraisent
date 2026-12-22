import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
const notifyLater = vi.fn()
vi.mock('@/lib/notifications/later', () => ({ notifyLater }))
const redirect = vi.fn()
vi.mock('next/navigation', () => ({ redirect }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
const rpc = vi.fn()
const select = vi.fn()
const eq = vi.fn(() => ({ select }))
const update = vi.fn(() => ({ eq }))
let claims: { sub: string } | null = { sub: 'u1' }
vi.mock('@/lib/supabase/server', () => ({
  createServerSupabase: async () => ({
    auth: { getClaims: async () => ({ data: claims ? { claims } : null }) },
    rpc,
    from: () => ({ update }),
  }),
}))

const { acceptCourse, confirmDelivery, failCourse, releaseCourse, markPickedUp, registerDriver, setOnline } = await import('@/app/actions/driver')

describe('actions livreur', () => {
  beforeEach(() => {
    claims = { sub: 'u1' }
    rpc.mockReset().mockResolvedValue({ data: {}, error: null })
    select.mockReset().mockResolvedValue({ data: [{ id: 'u1' }], error: null })
    update.mockClear()
    eq.mockClear()
  })

  it('inscrit un livreur avec son véhicule', async () => {
    await expect(registerDriver({ vehicleType: 'scooter' })).resolves.toEqual({})
    expect(rpc).toHaveBeenCalledWith('register_driver', { p_vehicle_type: 'scooter' })
  })

  it('refuse un véhicule inconnu sans toucher la base', async () => {
    await expect(registerDriver({ vehicleType: 'avion' })).resolves.toEqual({ error: 'Choisissez votre véhicule' })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('relaie le refus de la base (compte non client)', async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: 'P0001', message: 'Seul un compte client peut devenir livreur' } })
    await expect(registerDriver({ vehicleType: 'vélo' })).resolves.toEqual({ error: 'Seul un compte client peut devenir livreur' })
  })

  it('passe en ligne sur sa propre ligne', async () => {
    await expect(setOnline(true)).resolves.toEqual({})
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ is_online: true }))
    expect(eq).toHaveBeenCalledWith('id', 'u1')
    await expect(setOnline(false)).resolves.toEqual({})
    expect(update).toHaveBeenLastCalledWith({ is_online: false })
  })

  it('signale un compte livreur suspendu (aucune ligne modifiée)', async () => {
    select.mockResolvedValueOnce({ data: [], error: null })
    await expect(setOnline(true)).resolves.toEqual({ error: 'Compte livreur introuvable ou suspendu' })
  })

  it('exige une connexion', async () => {
    claims = null
    await expect(setOnline(true)).resolves.toEqual({ error: 'Connectez-vous' })
    await expect(registerDriver({ vehicleType: 'vélo' })).resolves.toEqual({ error: 'Connectez-vous' })
  })

  it('accepte une course et relaie « Course déjà prise »', async () => {
    const id = '00000000-0000-4000-8000-0000000005c1'
    await expect(acceptCourse(id)).resolves.toEqual({ ok: true })
    expect(rpc).toHaveBeenCalledWith('driver_accept_order', { p_order_id: id })
    rpc.mockResolvedValueOnce({ data: null, error: { code: 'P0001', message: 'Course déjà prise' } })
    await expect(acceptCourse(id)).resolves.toEqual({ ok: false, error: 'Course déjà prise' })
    await expect(acceptCourse('pas-un-id')).resolves.toEqual({ ok: false, error: 'Course introuvable' })
  })

  it('récupère la commande', async () => {
    const id = '00000000-0000-4000-8000-0000000006c1'
    await expect(markPickedUp(id)).resolves.toEqual({})
    expect(rpc).toHaveBeenCalledWith('mark_picked_up', { p_order_id: id })
  })

  it('rend une course : cherche un autre livreur et revient aux courses', async () => {
    const id = '00000000-0000-4000-8000-0000000006c1'
    await releaseCourse(id)
    expect(rpc).toHaveBeenCalledWith('driver_release_order', { p_order_id: id })
    expect(notifyLater).toHaveBeenCalledWith('released', id)
    expect(notifyLater).toHaveBeenCalledWith('ready', id)
    expect(redirect).toHaveBeenCalledWith('/livreur/offers')
  })

  it('livraison impossible : motif obligatoire', async () => {
    const id = '00000000-0000-4000-8000-0000000006c1'
    await expect(failCourse(id, '  ')).resolves.toEqual({ error: "Indiquez ce qui s'est passé" })
    expect(rpc).not.toHaveBeenCalled()
    await expect(failCourse(id, ' Client absent ')).resolves.toEqual({})
    expect(rpc).toHaveBeenCalledWith('driver_fail_order', { p_order_id: id, p_reason: 'Client absent' })
    expect(notifyLater).toHaveBeenCalledWith('failed', id)
  })

  it('livraison : vérifie la saisie puis relaie la réponse de la base', async () => {
    const id = '00000000-0000-4000-8000-0000000006c1'
    await expect(confirmDelivery(id, '12', 1200)).resolves.toEqual({ ok: false, error: 'Le code fait 4 chiffres' })
    await expect(confirmDelivery(id, '1234', -5)).resolves.toEqual({ ok: false, error: 'Montant reçu invalide' })
    expect(rpc).not.toHaveBeenCalled()

    rpc.mockResolvedValueOnce({ data: { ok: false, error: 'Code incorrect', remaining: 3 }, error: null })
    await expect(confirmDelivery(id, '0000', 1200)).resolves.toEqual({ ok: false, error: 'Code incorrect', remaining: 3 })
    rpc.mockResolvedValueOnce({ data: { ok: true, order: {} }, error: null })
    expect(notifyLater).not.toHaveBeenCalledWith('delivered', id)
    await expect(confirmDelivery(id, ' 1234 ', 1200)).resolves.toEqual({ ok: true })
    expect(notifyLater).toHaveBeenCalledWith('delivered', id)
    expect(rpc).toHaveBeenLastCalledWith('confirm_delivery', { p_order_id: id, p_code: '1234', p_cash_received_dzd: 1200 })
  })
})
