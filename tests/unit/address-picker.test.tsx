import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

// La carte est testée à part : ici on la remplace par un bouton qui simule un clic.
vi.mock('@/components/map/MapView', () => ({
  MapView: ({ onMapClick }: { onMapClick?: (p: { lat: number; lng: number }) => void }) => (
    <button type="button" onClick={() => onMapClick?.({ lat: 36.72, lng: 3.18 })}>
      carte
    </button>
  ),
}))
const searchAddress = vi.fn()
const reverseGeocode = vi.fn()
vi.mock('@/lib/geo/geocode', () => ({ searchAddress, reverseGeocode }))

const { AddressPicker } = await import('@/components/map/AddressPicker')

function stubGeolocation(impl: (ok: PositionCallback, err: PositionErrorCallback) => void) {
  vi.stubGlobal('navigator', { ...navigator, geolocation: { getCurrentPosition: impl } })
}

describe('AddressPicker', () => {
  beforeEach(() => {
    searchAddress.mockReset().mockResolvedValue([])
    reverseGeocode.mockReset().mockResolvedValue(null)
  })
  afterEach(() => vi.unstubAllGlobals())

  it('affiche la saisie manuelle si la géolocalisation est refusée', async () => {
    stubGeolocation((_ok, err) => err({ code: 1, message: 'denied' } as GeolocationPositionError))
    render(<AddressPicker value={null} onChange={vi.fn()} />)
    await userEvent.click(screen.getByRole('button', { name: 'Ma position' }))
    expect(screen.getByPlaceholderText("Saisir l'adresse")).toBeInTheDocument()
    expect(screen.getByText(/géolocalisation.*refus/i)).toBeInTheDocument()
  })

  it('ne plante pas si le navigateur n’a pas de géolocalisation', async () => {
    vi.stubGlobal('navigator', { ...navigator, geolocation: undefined })
    render(<AddressPicker value={null} onChange={vi.fn()} />)
    await userEvent.click(screen.getByRole('button', { name: 'Ma position' }))
    expect(screen.getByText(/indisponible/i)).toBeInTheDocument()
  })

  it('Ma position remplit l’adresse avec le géocodage inverse', async () => {
    stubGeolocation((ok) => ok({ coords: { latitude: 36.75, longitude: 3.06 } } as GeolocationPosition))
    reverseGeocode.mockResolvedValue('Rue Didouche Mourad, Alger')
    const onChange = vi.fn()
    render(<AddressPicker value={null} onChange={onChange} />)
    await userEvent.click(screen.getByRole('button', { name: 'Ma position' }))
    await vi.waitFor(() =>
      expect(onChange).toHaveBeenLastCalledWith({ address: 'Rue Didouche Mourad, Alger', lat: 36.75, lng: 3.06 }),
    )
  })

  it('recherche une adresse et choisit un résultat', async () => {
    searchAddress.mockResolvedValue([{ label: 'Bab Ezzouar, Alger', lat: 36.72, lng: 3.18 }])
    const onChange = vi.fn()
    render(<AddressPicker value={null} onChange={onChange} />)
    await userEvent.type(screen.getByPlaceholderText("Saisir l'adresse"), 'Bab Ezz')
    await userEvent.click(await screen.findByRole('button', { name: 'Bab Ezzouar, Alger' }))
    expect(onChange).toHaveBeenCalledWith({ address: 'Bab Ezzouar, Alger', lat: 36.72, lng: 3.18 })
  })

  it('un clic sur la carte place le point même sans adresse trouvée', async () => {
    const onChange = vi.fn()
    render(<AddressPicker value={null} onChange={onChange} />)
    await userEvent.click(screen.getByRole('button', { name: 'carte' }))
    await vi.waitFor(() =>
      expect(onChange).toHaveBeenLastCalledWith({ address: 'Point choisi sur la carte (36.72000, 3.18000)', lat: 36.72, lng: 3.18 }),
    )
  })

  it('carte d’abord : saisie repliée, ouverte à la demande ou si la position est refusée', async () => {
    render(<AddressPicker value={null} onChange={vi.fn()} mapFirst />)
    expect(screen.queryByPlaceholderText("Saisir l'adresse")).toBeNull()
    expect(screen.getByRole('button', { name: 'carte' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Je connais l’adresse, la saisir' }))
    expect(screen.getByPlaceholderText("Saisir l'adresse")).toBeInTheDocument()
  })

  it('carte d’abord : position refusée → saisie affichée', async () => {
    stubGeolocation((_ok, err) => err({ code: 1, message: 'denied' } as GeolocationPositionError))
    render(<AddressPicker value={null} onChange={vi.fn()} mapFirst />)
    await userEvent.click(screen.getByRole('button', { name: 'Ma position' }))
    expect(screen.getByPlaceholderText("Saisir l'adresse")).toBeInTheDocument()
  })
})
