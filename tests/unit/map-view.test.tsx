import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'

type Handler = (e: { lngLat: { lat: number; lng: number } }) => void
const maps: Array<{ handlers: Record<string, Handler>; options: Record<string, unknown>; removed: boolean; fits: unknown[] }> = []
const markers: Array<{ lngLat: [number, number]; removed: boolean }> = []

vi.mock('maplibre-gl', () => {
  class Map {
    handlers: Record<string, Handler> = {}
    removed = false
    fits: unknown[] = []
    constructor(public options: Record<string, unknown>) {
      maps.push(this)
    }
    on(event: string, h: Handler) {
      this.handlers[event] = h
      return this
    }
    addControl() {
      return this
    }
    getSource() {
      return undefined
    }
    isStyleLoaded() {
      return false
    }
    easeTo() {}
    fitBounds(b: unknown) {
      this.fits.push(b)
    }
    getBounds() {
      return { contains: () => true }
    }
    remove() {
      this.removed = true
    }
  }
  class Marker {
    lngLat: [number, number] = [0, 0]
    removed = false
    constructor() {
      markers.push(this)
    }
    getLngLat() {
      return { lng: this.lngLat[0], lat: this.lngLat[1] }
    }
    setLngLat(ll: [number, number]) {
      this.lngLat = ll
      return this
    }
    setPopup() {
      return this
    }
    addTo() {
      return this
    }
    remove() {
      this.removed = true
    }
  }
  class Popup {
    setText() {
      return this
    }
  }
  class NavigationControl {}
  return { Map, Marker, Popup, NavigationControl, setWorkerUrl, getVersion: () => '6.23.0' }
})
const setWorkerUrl = vi.hoisted(() => vi.fn())

const { MapView } = await import('@/components/map/MapView')

describe('MapView', () => {
  beforeEach(() => {
    maps.length = 0
    markers.length = 0
    vi.stubEnv('NEXT_PUBLIC_MAP_API_KEY', 'k')
  })

  it('ajoute un marqueur par entrée et transmet le clic carte en { lat, lng }', async () => {
    const onMapClick = vi.fn()
    render(
      <MapView
        center={{ lat: 36.75, lng: 3.06 }}
        markers={[
          { lat: 36.75, lng: 3.06, label: 'Boutique' },
          { lat: 36.72, lng: 3.18, label: 'Client' },
        ]}
        onMapClick={onMapClick}
      />,
    )
    await waitFor(() => expect(markers).toHaveLength(2))
    expect(markers.map((m) => m.lngLat)).toEqual([[3.06, 36.75], [3.18, 36.72]])
    expect(maps[0].options.style).toContain('api.maptiler.com')
    maps[0].handlers.click({ lngLat: { lat: 36.7, lng: 3.1 } })
    expect(onMapClick).toHaveBeenCalledWith({ lat: 36.7, lng: 3.1 })
  })

  it('charge le worker MapLibre depuis /maplibre avant de créer la carte (Turbopack ne le sert pas)', async () => {
    render(<MapView center={{ lat: 36.75, lng: 3.06 }} markers={[]} />)
    await waitFor(() => expect(maps).toHaveLength(1))
    expect(setWorkerUrl).toHaveBeenCalledWith('/maplibre/maplibre-gl-worker.mjs?v=6.23.0')
  })

  it('libère la carte au démontage', async () => {
    const { unmount } = render(<MapView center={{ lat: 36.75, lng: 3.06 }} markers={[]} />)
    await waitFor(() => expect(maps).toHaveLength(1))
    unmount()
    expect(maps[0].removed).toBe(true)
  })

  it('déplace le livreur au lieu de recréer son repère', async () => {
    const at = (lat: number) => [{ id: 'driver', icon: 'driver' as const, lat, lng: 3.06, label: 'Livreur' }]
    const { rerender } = render(<MapView center={{ lat: 36.75, lng: 3.06 }} markers={at(36.75)} />)
    await waitFor(() => expect(markers).toHaveLength(1))
    rerender(<MapView center={{ lat: 36.75, lng: 3.06 }} markers={at(36.8)} />) // 5 km : saut direct
    expect(markers).toHaveLength(1)
    expect(markers[0].lngLat).toEqual([3.06, 36.8])
    rerender(<MapView center={{ lat: 36.75, lng: 3.06 }} markers={[]} />)
    expect(markers[0].removed).toBe(true)
  })

  it('cadre les points, puis laisse la main dès que la personne bouge la carte', async () => {
    const fit = [{ lat: 36.75, lng: 3.06 }, { lat: 36.72, lng: 3.18 }]
    render(<MapView center={fit[0]} markers={[]} fit={fit} />)
    await waitFor(() => expect(maps[0]?.fits).toEqual([[[3.06, 36.72], [3.18, 36.75]]]))
    expect(screen.queryByRole('button', { name: 'Recentrer la carte' })).toBeNull()
    act(() => maps[0].handlers.movestart({ originalEvent: {} } as never))
    fireEvent.click(screen.getByRole('button', { name: 'Recentrer la carte' }))
    expect(maps[0].fits).toHaveLength(2)
    expect(screen.queryByRole('button', { name: 'Recentrer la carte' })).toBeNull()
  })
})
