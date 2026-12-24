import { describe, expect, it, vi } from 'vitest'
import { groupByPickup, nextInGroup } from '@/lib/driver/offer-groups'
import { createMarkerElement, updateMarkerElement } from '@/lib/geo/map-markers'
import { bearing, remainingRoute } from '@/lib/geo/movement'
import type { CourseOffer } from '@/lib/queries/courses'

describe('déplacement du livreur', () => {
  it('donne le cap depuis le nord', () => {
    const at = { lat: 36.47, lng: 2.83 }
    expect(bearing(at, { lat: 36.48, lng: 2.83 })).toBeCloseTo(0)
    expect(bearing(at, { lat: 36.47, lng: 2.84 })).toBeCloseTo(90, 1)
    expect(bearing(at, { lat: 36.46, lng: 2.83 })).toBeCloseTo(180)
  })

  const route: GeoJSON.LineString = { type: 'LineString', coordinates: [[2.8, 36.47], [2.82, 36.47], [2.82, 36.48]] }
  it('coupe l’itinéraire déjà parcouru', () => {
    const left = remainingRoute(route, { lat: 36.4702, lng: 2.81 }).coordinates
    expect(left).toHaveLength(3)
    expect(left[0][0]).toBeCloseTo(2.81)
    expect(left[0][1]).toBeCloseTo(36.47)
    expect(left.slice(1)).toEqual([[2.82, 36.47], [2.82, 36.48]])
  })
  it('garde tout l’itinéraire si le livreur n’est pas dessus', () => {
    expect(remainingRoute(route, { lat: 36.5, lng: 2.81 })).toBe(route)
  })
})

describe('repères', () => {
  it('pose le nom d’une boutique en texte, jamais en HTML', () => {
    const el = createMarkerElement({ lat: 0, lng: 0, icon: 'shop', label: 'x', caption: '<img src=x onerror=alert(1)>' })
    expect(el.querySelector('img')).toBeNull()
    expect(el.textContent).toBe('<img src=x onerror=alert(1)>')
  })
  it('garde le même bouton de prix quand la course est choisie', () => {
    const onSelect = vi.fn()
    const m = { lat: 0, lng: 0, label: 'El Baraka : 250 DA', price: '250 DA', onSelect }
    const el = createMarkerElement(m)
    const button = el.querySelector('button')!
    updateMarkerElement(el, { ...m, selected: true })
    expect(el.querySelector('button')).toBe(button)
    expect(button.getAttribute('aria-pressed')).toBe('true')
    button.click()
    expect(onSelect).toHaveBeenCalledOnce()
  })
})

describe('courses du même lieu', () => {
  const offer = (id: string, lat: number) => ({ id, pickup: { lat, lng: 2.83 } }) as CourseOffer
  it('une seule pastille, chaque toucher passe à la suivante', () => {
    const groups = groupByPickup([offer('a', 36.47), offer('b', 36.48), offer('c', 36.47)])
    expect(groups.map((g) => g.offers.map((o) => o.id))).toEqual([['a', 'c'], ['b']])
    expect(nextInGroup(groups[0], null)).toBe('a')
    expect(nextInGroup(groups[0], 'a')).toBe('c')
    expect(nextInGroup(groups[0], 'c')).toBe('a')
  })
})
