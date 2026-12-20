import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, waitFor } from '@testing-library/react'

type Handler = (e: { lngLat: { lat: number; lng: number } }) => void
const maps: Array<{ handlers: Record<string, Handler>; options: Record<string, unknown>; removed: boolean }> = []
const markers: Array<{ lngLat: [number, number]; removed: boolean }> = []

vi.mock('maplibre-gl', () => {
  class Map {
    handlers: Record<string, Handler> = {}
    removed = false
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
})
