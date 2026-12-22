import { describe, expect, it } from 'vitest'
import { summarize } from '@/lib/queries/reviews'

const review = (stars: number) => ({ stars, comment: null, month: '2026-12-01' })

describe('avis du livreur', () => {
  it('moyenne à une décimale et répartition de 5 à 1', () => {
    const { average, counts } = summarize([review(5), review(5), review(4)])
    expect(average).toBe(4.7)
    expect(counts.map((c) => c.count)).toEqual([2, 1, 0, 0, 0])
  })
  it('sans avis, pas de moyenne', () => {
    expect(summarize([]).average).toBeNull()
  })
})
