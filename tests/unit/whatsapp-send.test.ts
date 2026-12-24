import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
const { askForPhone } = await import('@/lib/whatsapp-send')
const fetchMock = vi.fn()

describe('demande de numéro sur WhatsApp', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock.mockReset().mockResolvedValue(new Response('{}')))
    vi.stubEnv('WHATSAPP_ACCESS_TOKEN', 'jeton')
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  it('envoie le bouton de Meta à la personne', async () => {
    expect(await askForPhone('DZ.1')).toBe(true)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('https://graph.facebook.com/v27.0/1538208236043922/messages')
    expect(init.headers.authorization).toBe('Bearer jeton')
    expect(JSON.parse(init.body)).toMatchObject({ recipient: 'DZ.1', type: 'interactive', interactive: { type: 'request_contact_info', action: { name: 'request_contact_info' } } })
  })

  it('n’envoie rien sans jeton, et signale un refus ou une panne', async () => {
    fetchMock.mockResolvedValueOnce(new Response('{"error":{"code":190,"message":"expired"}}', { status: 401 }))
    expect(await askForPhone('DZ.1')).toBe(false)
    fetchMock.mockRejectedValueOnce(new Error('réseau'))
    expect(await askForPhone('DZ.1')).toBe(false)
    vi.stubEnv('WHATSAPP_ACCESS_TOKEN', '')
    expect(await askForPhone('DZ.1')).toBe(false)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})
