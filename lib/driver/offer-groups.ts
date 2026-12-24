import type { CourseOffer } from '@/lib/queries/courses'

export type OfferGroup = { id: string; lat: number; lng: number; offers: CourseOffer[] }

/** Une pastille par lieu de retrait, à 100 m près : sinon deux courses voisines se cachent. */
export function groupByPickup(offers: CourseOffer[]): OfferGroup[] {
  const groups = new Map<string, OfferGroup>()
  for (const o of offers) {
    if (!o.pickup) continue
    const id = `${o.pickup.lat.toFixed(3)},${o.pickup.lng.toFixed(3)}`
    const group = groups.get(id)
    if (group) group.offers.push(o)
    else groups.set(id, { id, lat: o.pickup.lat, lng: o.pickup.lng, offers: [o] })
  }
  return [...groups.values()]
}

/** Course à montrer quand on touche une pastille : la première, puis la suivante à chaque toucher. */
export function nextInGroup(group: OfferGroup, selectedId: string | null): string {
  const i = group.offers.findIndex((o) => o.id === selectedId)
  return group.offers[(i + 1) % group.offers.length].id
}
