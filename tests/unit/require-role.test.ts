import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

const redirect = vi.fn((url: string) => {
  throw new Error(`REDIRECT:${url}`)
})
const notFound = vi.fn(() => {
  throw new Error('NOT_FOUND')
})
vi.mock('next/navigation', () => ({ redirect, notFound }))

let claims: { sub: string } | null = null
let profile: Record<string, unknown> | null = null
vi.mock('@/lib/supabase/server', () => ({
  createServerSupabase: async () => ({
    auth: { getClaims: async () => ({ data: claims ? { claims } : null, error: null }) },
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: profile, error: null }) }),
      }),
    }),
  }),
}))

const { requireRole } = await import('@/lib/auth/require-role')

describe('requireRole', () => {
  beforeEach(() => {
    claims = null
    profile = null
    redirect.mockClear()
    notFound.mockClear()
  })

  it('redirige vers /login avec next si non connecté', async () => {
    await expect(requireRole('boutique', '/boutique/orders')).rejects.toThrow('REDIRECT:/login?next=%2Fboutique%2Forders')
  })

  it('404 si le rôle ne correspond pas', async () => {
    claims = { sub: 'u1' }
    profile = { id: 'u1', role: 'client', full_name: 'A', phone: null, is_active: true }
    await expect(requireRole('boutique')).rejects.toThrow('NOT_FOUND')
  })

  it('404 si le compte est désactivé', async () => {
    claims = { sub: 'u1' }
    profile = { id: 'u1', role: 'boutique', full_name: 'A', phone: null, is_active: false }
    await expect(requireRole('boutique')).rejects.toThrow('NOT_FOUND')
  })

  it('renvoie le profil si le rôle est autorisé', async () => {
    claims = { sub: 'u1' }
    profile = { id: 'u1', role: 'livreur', full_name: 'A', phone: null, is_active: true }
    await expect(requireRole(['livreur', 'admin'])).resolves.toMatchObject({ role: 'livreur' })
  })
})
