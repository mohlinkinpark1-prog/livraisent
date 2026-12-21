import { describe, expect, it } from 'vitest'
import { getMapProvider } from '@/lib/geo/provider'

const FORBIDDEN = ['tile.openstreetmap.org', 'photon.komoot.io', 'router.project-osrm.org']

describe('getMapProvider', () => {
  it('MapTiler par défaut : style et géocodage avec la clé, limités à l’Algérie en français', () => {
    const p = getMapProvider({ NEXT_PUBLIC_MAP_API_KEY: 'k123' })
    expect(p.name).toBe('maptiler')
    expect(p.styleUrl).toBe('https://api.maptiler.com/maps/streets-v2/style.json?key=k123')
    const url = new URL(p.geocodeUrl('rue Didouche Mourad', { lat: 36.75, lng: 3.06 }))
    expect(url.origin + url.pathname).toBe('https://api.maptiler.com/geocoding/rue%20Didouche%20Mourad.json')
    expect(url.searchParams.get('key')).toBe('k123')
    expect(url.searchParams.get('country')).toBe('dz')
    expect(url.searchParams.get('language')).toBe('fr')
    expect(url.searchParams.get('proximity')).toBe('3.06,36.75')
  })

  it('MapTiler : géocodage inverse au format lng,lat', () => {
    const p = getMapProvider({ NEXT_PUBLIC_MAP_PROVIDER: 'maptiler', NEXT_PUBLIC_MAP_API_KEY: 'k' })
    expect(p.reverseGeocodeUrl({ lat: 36.75, lng: 3.06 })).toContain('/geocoding/3.06,36.75.json?')
  })

  it('MapTiler : lit place_name et geometry [lng, lat]', () => {
    const p = getMapProvider({ NEXT_PUBLIC_MAP_API_KEY: 'k' })
    const places = p.parseGeocode({
      type: 'FeatureCollection',
      features: [
        { place_name: 'Rue Didouche Mourad, Alger, Algérie', geometry: { type: 'Point', coordinates: [3.0588, 36.7538] } },
        { text: 'Bab Ezzouar', center: [3.1828, 36.7213] },
      ],
    })
    expect(places).toEqual([
      { label: 'Rue Didouche Mourad, Alger, Algérie', lat: 36.7538, lng: 3.0588 },
      { label: 'Bab Ezzouar', lat: 36.7213, lng: 3.1828 },
    ])
  })

  it('Stadia : style et géocodage avec la clé, limités à l’Algérie', () => {
    const p = getMapProvider({ NEXT_PUBLIC_MAP_PROVIDER: 'stadia', NEXT_PUBLIC_MAP_API_KEY: 's1' })
    expect(p.styleUrl).toContain('api_key=s1')
    const url = new URL(p.geocodeUrl('Bab Ezzouar'))
    expect(url.searchParams.get('api_key')).toBe('s1')
    expect(url.searchParams.get('boundary.country')).toBe('DZ')
    expect(p.parseGeocode({ features: [{ properties: { label: 'Bab Ezzouar' }, geometry: { coordinates: [3.18, 36.72] } }] }))
      .toEqual([{ label: 'Bab Ezzouar', lat: 36.72, lng: 3.18 }])
  })

  it('ignore les réponses mal formées', () => {
    const p = getMapProvider({ NEXT_PUBLIC_MAP_API_KEY: 'k' })
    expect(p.parseGeocode(null)).toEqual([])
    expect(p.parseGeocode({ features: [{ place_name: 'x' }] })).toEqual([])
  })

  it('erreur explicite si la clé manque ou le fournisseur est inconnu', () => {
    expect(() => getMapProvider({})).toThrow('Clé de carte manquante')
    expect(() => getMapProvider({ NEXT_PUBLIC_MAP_PROVIDER: 'osm', NEXT_PUBLIC_MAP_API_KEY: 'k' })).toThrow('Fournisseur de carte inconnu')
  })

  it('n’utilise jamais les serveurs publics interdits en production', () => {
    for (const name of ['maptiler', 'stadia']) {
      const p = getMapProvider({ NEXT_PUBLIC_MAP_PROVIDER: name, NEXT_PUBLIC_MAP_API_KEY: 'k' })
      const urls = [p.styleUrl, p.geocodeUrl('x'), p.reverseGeocodeUrl({ lat: 1, lng: 2 })].join(' ')
      for (const host of FORBIDDEN) expect(urls).not.toContain(host)
    }
  })
})
