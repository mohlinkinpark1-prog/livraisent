import { describe, expect, it } from 'vitest'
import { isUpcoming, scheduleError, toLocalInput } from '@/lib/errand/schedule'
import { chatOpen, mergeMessage, previewOf, type OrderMessage } from '@/lib/queries/messages'

const msg = (id: string, created_at: string): OrderMessage => ({ id, order_id: 'o', sender_id: 'u', body: id, created_at })

describe('messagerie', () => {
  it('ouverte seulement pendant la course', () => {
    expect(chatOpen({ status: 'assigned', driver_id: 'd' })).toBe(true)
    expect(chatOpen({ status: 'picked_up', driver_id: 'd' })).toBe(true)
    expect(chatOpen({ status: 'ready', driver_id: null })).toBe(false)
    expect(chatOpen({ status: 'delivered', driver_id: 'd' })).toBe(false)
  })

  it('fusionne sans doublon et dans l’ordre', () => {
    const a = msg('a', '2026-12-21T10:00:00Z')
    const b = msg('b', '2026-12-21T10:01:00Z')
    expect(mergeMessage([b], a).map((m) => m.id)).toEqual(['a', 'b'])
    expect(mergeMessage([a, b], a)).toHaveLength(2)
  })

  it('aperçu d’une ligne, coupé à 120 caractères', () => {
    expect(previewOf('  Je suis\n devant  ')).toBe('Je suis devant')
    expect(previewOf('x'.repeat(200))).toHaveLength(120)
  })
})

describe('livraison programmée', () => {
  const now = new Date('2026-12-21T13:00:00Z')
  it('entre 45 minutes et 7 jours', () => {
    expect(scheduleError(new Date('2026-12-21T13:30:00Z'), now)).toBe('Programmez au moins 45 minutes à l’avance')
    expect(scheduleError(new Date('2026-12-29T13:00:00Z'), now)).toBe('Programmez au plus 7 jours à l’avance')
    expect(scheduleError(new Date('invalid'), now)).toBe('Choisissez la date et l’heure')
    expect(scheduleError(new Date('2026-12-21T15:00:00Z'), now)).toBeNull()
  })

  it('pas encore visible des livreurs avant l’ouverture', () => {
    expect(isUpcoming({ scheduled_for: '2026-12-21T15:00:00Z', ready_at: '2026-12-21T14:30:00Z' }, now)).toBe(true)
    expect(isUpcoming({ scheduled_for: '2026-12-21T13:20:00Z', ready_at: '2026-12-21T12:50:00Z' }, now)).toBe(false)
    expect(isUpcoming({ scheduled_for: null, ready_at: '2026-12-21T14:30:00Z' }, now)).toBe(false)
  })

  it('format du champ date-heure', () => {
    expect(toLocalInput(new Date(2026, 11, 3, 8, 5))).toBe('2026-12-03T08:05')
  })
})
