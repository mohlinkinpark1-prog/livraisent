import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { PromoField } from '@/components/orders/PromoField'

vi.mock('@/app/actions/promo', () => ({ checkPromoCode: vi.fn() }))

it('propose la réduction de parrainage gagnée, en un geste', () => {
  const onChange = vi.fn()
  const { rerender } = render(<PromoField promo={null} onChange={onChange} rewards={[{ code: 'MERCIABCDE', discount_dzd: 100 }]} />)
  fireEvent.click(screen.getByRole('button', { name: /Utiliser ma réduction de parrainage/ }))
  expect(onChange).toHaveBeenCalledWith({ code: 'MERCIABCDE', discountDzd: 100 })
  rerender(<PromoField promo={null} onChange={onChange} />)
  expect(screen.queryByRole('button', { name: /parrainage/ })).toBeNull()
})
