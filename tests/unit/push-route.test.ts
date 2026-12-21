import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
const insert = vi.fn()
let claims: { sub: string } | null = { sub: 'u1' }
vi.mock('@/lib/supabase/server', () => ({
  createServerSupabase: async () => ({
    auth: { getClaims: async () => ({ data: claims ? { claims } : null }) },
    from: () => ({ insert }),
  }),
}))

const { POST } = await import('@/app/api/push/subscribe/route')
const valid = { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: { p256dh: 'BKey', auth: 'secret' } }
const req = (body: unknown) => new Request('http://localhost/api/push/subscribe', { method: 'POST', body: JSON.stringify(body) })

describe('POST /api/push/subscribe', () => {
  beforeEach(() => {
    claims = { sub: 'u1' }
    insert.mockReset().mockResolvedValue({ error: null })
  })

  it('401 si non connecté', async () => {
    claims = null
    expect((await POST(req(valid))).status).toBe(401)
    expect(insert).not.toHaveBeenCalled()
  })

  it('400 sans endpoint', async () => {
    expect((await POST(req({ keys: valid.keys }))).status).toBe(400)
    expect((await POST(req({ endpoint: 'http://pas-https', keys: valid.keys }))).status).toBe(400)
  })

  it('enregistre l’abonnement et répond 204', async () => {
    const res = await POST(req(valid))
    expect(res.status).toBe(204)
    expect(insert).toHaveBeenCalledWith({ user_id: 'u1', endpoint: valid.endpoint, keys: valid.keys })
  })

  it('déjà enregistré → 204 aussi', async () => {
    insert.mockResolvedValueOnce({ error: { code: '23505', message: 'duplicate' } })
    expect((await POST(req(valid))).status).toBe(204)
  })
})
