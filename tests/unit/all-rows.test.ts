import { describe, expect, it, vi } from 'vitest'
import { allRows } from '@/lib/queries/all-rows'

const table = Array.from({ length: 2300 }, (_, i) => i)

describe('allRows', () => {
  it('lit au-delà des 1000 lignes que la base renvoie', async () => {
    const page = vi.fn(async (from: number, to: number) => ({ data: table.slice(from, to + 1), error: null }))
    expect((await allRows<number>(page)).data).toEqual(table)
    expect(page).toHaveBeenCalledTimes(3)
  })
  it('s’arrête à la première erreur', async () => {
    const page = vi.fn(async () => ({ data: null, error: { message: 'panne' } }))
    expect((await allRows<number>(page)).error?.message).toBe('panne')
    expect(page).toHaveBeenCalledTimes(1)
  })
})
