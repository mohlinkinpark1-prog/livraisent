import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { DriverCash } from '@/components/driver/DriverCash'
import { groupDues, totalDue, type DueOrder } from '@/lib/driver/cash'
import { translate } from '@/lib/i18n/core'

const order = (id: string, shop_id: string, driver_id: string, shop_amount_dzd: number, delivered_at: string): DueOrder => ({
  id, shop_id, driver_id, shop_amount_dzd, delivered_at, shop: { name: `Boutique ${shop_id}`, phone: '0661223344' },
})

describe('caisse du livreur', () => {
  const dues = groupDues([
    order('o3', 'b', 'd1', 700, '2026-12-24T12:00:00Z'),
    order('o2', 'a', 'd1', 500, '2026-12-24T11:00:00Z'),
    order('o1', 'a', 'd1', 1000, '2026-12-23T10:00:00Z'),
    order('o4', 'a', 'd2', 50, '2026-12-24T13:00:00Z'),
  ])

  it('regroupe par livreur et par boutique, le plus ancien d’abord', () => {
    expect(dues.map((d) => [d.driverId, d.shopId, d.amountDzd, d.orderIds, d.since])).toEqual([
      ['d1', 'a', 1500, ['o1', 'o2'], '2026-12-23T10:00:00Z'],
      ['d1', 'b', 700, ['o3'], '2026-12-24T12:00:00Z'],
      ['d2', 'a', 50, ['o4'], '2026-12-24T13:00:00Z'],
    ])
    expect(totalDue(dues)).toBe(2250)
  })

  it('affiche ce que le livreur doit, ou qu’il ne doit rien', () => {
    const t = (s: string, v?: Record<string, string | number>) => translate('fr', s, v)
    const { rerender } = render(<DriverCash cashTodayDzd={2100} dues={dues.slice(0, 2)} t={t} />)
    expect(screen.getByText('Boutique a')).toBeTruthy()
    expect(screen.getByText('2 commandes')).toBeTruthy()
    rerender(<DriverCash cashTodayDzd={0} dues={[]} t={t} />)
    expect(screen.getByText('Vous ne devez rien aux boutiques.')).toBeTruthy()
  })
})
