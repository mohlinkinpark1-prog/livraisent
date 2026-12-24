import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('next/navigation', () => ({ redirect: vi.fn() }))
const sendText = vi.fn()
vi.mock('@/lib/whatsapp-send', () => ({ sendText }))
const insert = vi.fn()
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ from: () => ({ insert }) }) }))
const rpc = vi.fn()
let role = 'admin'
let last: object | null
vi.mock('@/lib/supabase/server', () => ({
  createServerSupabase: async () => ({
    auth: { getClaims: async () => ({ data: { claims: { sub: 'u1' } } }) },
    from: (table: string) => {
      const q: Record<string, unknown> = { maybeSingle: async () => ({ data: table === 'profiles' ? { role, is_active: true } : last }) }
      for (const k of ['select', 'eq', 'in', 'order', 'limit']) q[k] = () => q
      return q
    },
    rpc,
  }),
}))
const { replyWhatsapp } = await import('@/app/actions/admin')
const { groupWhatsapp } = await import('@/lib/queries/admin')

const ago = (h: number) => new Date(Date.now() - h * 3600_000).toISOString()

describe('répondre sur WhatsApp', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    role = 'admin'
    last = { phone: '213555667788', user_id: 'DZ.1', name: 'Amina', sent_at: ago(1) }
    sendText.mockResolvedValue('wamid.r')
    insert.mockResolvedValue({ error: null })
    rpc.mockResolvedValue({ error: null })
  })

  it('envoie, garde la réponse et range les messages', async () => {
    expect(await replyWhatsapp(['a'], ' Oui ')).toEqual({})
    expect(sendText).toHaveBeenCalledWith('213555667788', 'Oui')
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ id: 'wamid.r', body: 'Oui', outgoing: true, phone: '213555667788' }))
    expect(rpc).toHaveBeenCalledWith('admin_handle_whatsapp', { p_ids: ['a'] })
  })

  it('répond aussi à un numéro caché', async () => {
    last = { phone: null, user_id: 'DZ.1', name: 'Amina', sent_at: ago(1) }
    await replyWhatsapp(['a'], 'Oui')
    expect(sendText).toHaveBeenCalledWith({ userId: 'DZ.1' }, 'Oui')
  })

  it('n’envoie rien sans être admin, après 24 h ou sans texte', async () => {
    role = 'client'
    expect((await replyWhatsapp(['a'], 'Oui')).error).toMatch(/administrateurs/)
    role = 'admin'
    expect((await replyWhatsapp(['a'], '  ')).error).toMatch(/Écrivez/)
    last = { phone: '213555667788', user_id: null, name: null, sent_at: ago(25) }
    expect((await replyWhatsapp(['a'], 'Oui')).error).toMatch(/24 h/)
    expect(sendText).not.toHaveBeenCalled()
  })

  it('laisse le message à traiter si la réponse n’est pas partie', async () => {
    sendText.mockResolvedValue(null)
    expect((await replyWhatsapp(['a'], 'Oui')).error).toMatch(/pas partie/)
    expect(rpc).not.toHaveBeenCalled()
  })

  it('une réponse ne rouvre pas les 24 h, un numéro caché reste une seule conversation', () => {
    const row = { phone: null, user_id: 'DZ.1', name: 'Amina', body: 'x' }
    const [thread, ...others] = groupWhatsapp([
      { ...row, id: 'r', sent_at: ago(2), outgoing: true },
      { ...row, id: 'q', sent_at: ago(30), outgoing: false },
    ])
    expect(others).toEqual([])
    expect(thread.messages.map((m) => m.id)).toEqual(['q', 'r'])
    expect(thread.canReply).toBe(false)
  })
})
