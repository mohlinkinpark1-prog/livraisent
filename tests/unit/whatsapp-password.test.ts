import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
const sendText = vi.fn()
vi.mock('@/lib/whatsapp-send', () => ({ sendText }))
const { sendPasswordLinks } = await import('@/lib/whatsapp-password')

const rows: Record<string, unknown[]> = {}
const neq = vi.fn()
const read = (table: string) => {
  const q: Record<string, unknown> = { then: (ok: (r: unknown) => unknown) => ok({ data: rows[table] ?? [], error: null }) }
  for (const k of ['select', 'eq', 'gte', 'limit']) q[k] = () => q
  q.neq = (...a: unknown[]) => (neq(...a), q)
  return q
}
const getUserById = vi.fn()
const generateLink = vi.fn()
const admin = { from: read, auth: { admin: { getUserById, generateLink } } } as never
const send = () => sendPasswordLinks(admin, '213555667788', 'https://x.dz')

describe('lien de nouveau mot de passe', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    rows.profiles = [{ id: 'u1' }]
    rows.whatsapp_messages = [{ body: 'mot de passe' }]
    sendText.mockResolvedValue('wamid.r')
    getUserById.mockResolvedValue({ data: { user: { email: 'a@b.dz' } } })
    generateLink.mockResolvedValue({ data: { properties: { hashed_token: 'abc' } } })
  })

  it('part au numéro du compte, jamais pour un admin', async () => {
    expect(await send()).toBe(true)
    expect(generateLink).toHaveBeenCalledWith({ type: 'recovery', email: 'a@b.dz' })
    expect(sendText.mock.calls[0][0]).toBe('213555667788')
    expect(sendText.mock.calls[0][1]).toContain('https://x.dz/nouveau-mot-de-passe?token=abc')
    expect(neq).toHaveBeenCalledWith('role', 'admin')
  })

  it('sans compte avec e-mail, prévient la personne et laisse l’admin aider', async () => {
    getUserById.mockResolvedValue({ data: { user: { email: '' } } })
    expect(await send()).toBe(false)
    expect(generateLink).not.toHaveBeenCalled()
    expect(sendText.mock.calls[0][1]).toMatch(/Aucun compte/)
  })

  it('s’arrête après trois demandes par jour, ou si le numéro est étranger', async () => {
    rows.whatsapp_messages = Array(4).fill({ body: 'mot de passe' })
    expect(await send()).toBe(false)
    expect(await sendPasswordLinks(admin, '33612345678', 'https://x.dz')).toBe(false)
    expect(sendText).not.toHaveBeenCalled()
  })

  it('n’est pas réglé si le lien n’est pas parti', async () => {
    sendText.mockResolvedValue(null)
    expect(await send()).toBe(false)
  })
})
