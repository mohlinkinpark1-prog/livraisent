import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'

vi.mock('server-only', () => ({}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/notifications/later', () => ({ notifyLater: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }))
vi.mock('@/lib/supabase/client', () => ({ createBrowserClient: vi.fn() }))
const rpc = vi.fn()
let profile: { role: string; is_active: boolean } | null = { role: 'admin', is_active: true }
vi.mock('@/lib/supabase/server', () => ({
  createServerSupabase: async () => ({
    auth: { getClaims: async () => ({ data: { claims: { sub: 'u1' } } }) },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: profile }) }) }) }),
    rpc,
  }),
}))

const { fitWithin, isValidPlate, normalizePlate, requiredDocuments } = await import('@/lib/driver/documents')
const { submitDriverDocuments } = await import('@/app/actions/driver')
const { reviewDriver } = await import('@/app/actions/admin')
const { DriverDocumentsForm } = await import('@/components/driver/DriverDocumentsForm')

const DRIVER = '00000000-0000-4000-8000-000000000b01'

describe('documents demandés', () => {
  it('vélo : pièce d’identité seulement ; moteur : identité, permis et plaque', () => {
    expect(requiredDocuments('vélo')).toEqual(['identite'])
    expect(requiredDocuments('moto')).toEqual(['identite', 'permis', 'plaque'])
  })
  it('reconnaît une plaque algérienne', () => {
    expect(normalizePlate('  12345   116 16 ')).toBe('12345 116 16')
    expect(isValidPlate('12345 116 16')).toBe(true)
    expect(isValidPlate('00123-115-31')).toBe(true)
    expect(isValidPlate('abc')).toBe(false)
  })
  it('réduit une grande photo sans l’agrandir', () => {
    expect(fitWithin(4032, 3024, 1600)).toEqual({ width: 1600, height: 1200 })
    expect(fitWithin(800, 600, 1600)).toEqual({ width: 800, height: 600 })
  })
})

describe('envoi et validation', () => {
  beforeEach(() => {
    profile = { role: 'admin', is_active: true }
    rpc.mockReset().mockResolvedValue({ data: {}, error: null })
  })

  it('le livreur envoie ses documents avec la plaque', async () => {
    await expect(submitDriverDocuments(' 12345 116 16 ')).resolves.toEqual({})
    expect(rpc).toHaveBeenCalledWith('submit_driver_documents', { p_plate_number: '12345 116 16' })
  })
  it('relaie un document manquant', async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: 'P0001', message: 'Document manquant : permis de conduire' } })
    await expect(submitDriverDocuments('')).resolves.toEqual({ error: 'Document manquant : permis de conduire' })
  })
  it('l’admin valide', async () => {
    await expect(reviewDriver(DRIVER, true, '')).resolves.toEqual({})
    expect(rpc).toHaveBeenCalledWith('admin_review_driver', { p_driver_id: DRIVER, p_approve: true, p_note: null })
  })
  it('un refus demande un motif', async () => {
    await expect(reviewDriver(DRIVER, false, '  ')).resolves.toEqual({ error: 'Indiquez au livreur ce qu’il doit corriger' })
    expect(rpc).not.toHaveBeenCalled()
  })
  it('un non-admin ne peut pas valider', async () => {
    profile = { role: 'livreur', is_active: true }
    await expect(reviewDriver(DRIVER, true, '')).resolves.toEqual({ error: 'Réservé aux administrateurs' })
    expect(rpc).not.toHaveBeenCalled()
  })
})

describe('formulaire du livreur', () => {
  it('moto : trois photos et la plaque, envoi bloqué tant qu’il manque un document', () => {
    render(<DriverDocumentsForm driverId={DRIVER} vehicle="moto" uploaded={['identite']} plateNumber={null} rejectionNote={null} />)
    expect(screen.getByLabelText('Pièce d’identité')).toBeTruthy()
    expect(screen.getByLabelText('Permis de conduire')).toBeTruthy()
    expect(screen.getByLabelText('Plaque d’immatriculation')).toBeTruthy()
    expect(screen.getByText(/Il manque : permis de conduire, plaque d’immatriculation/)).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Envoyer pour vérification' }) as HTMLButtonElement).disabled).toBe(true)
  })
  it('vélo : la pièce d’identité suffit, et le motif du refus s’affiche', () => {
    render(<DriverDocumentsForm driverId={DRIVER} vehicle="vélo" uploaded={['identite']} plateNumber={null} rejectionNote="Photo floue" />)
    expect(screen.queryByLabelText('Permis de conduire')).toBeNull()
    expect(screen.queryByText('Numéro d’immatriculation')).toBeNull()
    expect(screen.getByText('À corriger : Photo floue')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Envoyer pour vérification' }) as HTMLButtonElement).disabled).toBe(false)
  })
  it('moto avec tout envoyé : la plaque doit être valide', () => {
    render(<DriverDocumentsForm driverId={DRIVER} vehicle="moto" uploaded={['identite', 'permis', 'plaque']} plateNumber={null} rejectionNote={null} />)
    const button = screen.getByRole('button', { name: 'Envoyer pour vérification' }) as HTMLButtonElement
    expect(button.disabled).toBe(true)
    fireEvent.change(screen.getByPlaceholderText('12345 116 16'), { target: { value: '12345 116 16' } })
    expect(button.disabled).toBe(false)
  })
})
