import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { dateLocale, FR_DATE_LOCALE } from '@/lib/i18n/core'
import { formatSchedule } from '@/lib/errand/schedule'
import { OrderTimeline } from '@/components/orders/OrderTimeline'

const evening = '2026-12-21T18:22:00Z' // 19:22 à Alger

describe('heures en 24 h', () => {
  it('français : 19:22 et jamais PM', () => {
    const s = new Date(evening).toLocaleTimeString(dateLocale('fr'), { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Algiers' })
    expect(s).toBe('19:22')
    expect(formatSchedule(evening)).not.toMatch(/AM|PM/)
  })
  it('arabe : chiffres latins et 24 h', () => {
    const s = new Date(evening).toLocaleTimeString(dateLocale('ar'), { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Algiers' })
    expect(s).toBe('19:22')
  })
  it('la locale française reste celle d’Algérie', () => {
    expect(FR_DATE_LOCALE.startsWith('fr-DZ')).toBe(true)
  })
})

describe('OrderTimeline : étape en cours', () => {
  it('signale l’étape en cours avec un badge', () => {
    render(<OrderTimeline status="accepted" />)
    const current = screen.getByText('Acceptée par la boutique').closest('li')!
    expect(current).toHaveAttribute('aria-current', 'step')
    expect(current).toHaveTextContent('En cours')
    expect(screen.getAllByText('En cours')).toHaveLength(1)
  })
  it('aucun badge une fois livrée', () => {
    render(<OrderTimeline status="delivered" />)
    expect(screen.queryByText('En cours')).toBeNull()
  })
})
