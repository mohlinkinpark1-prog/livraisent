import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
const sendNotification = vi.fn()
const setVapidDetails = vi.fn()
vi.mock('web-push', () => ({ sendNotification, setVapidDetails }))

const subs = [
  { id: 's1', endpoint: 'https://push.example/1', keys: { p256dh: 'a', auth: 'b' } },
  { id: 's2', endpoint: 'https://push.example/2', keys: { p256dh: 'c', auth: 'd' } },
]
const inFn = vi.fn()
const deleteFn = vi.fn(() => ({ in: inFn }))
const selectIn = vi.fn()
const admin = {
  from: vi.fn(() => ({
    select: () => ({ in: selectIn }),
    delete: deleteFn,
  })),
}
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => admin }))

const { sendPushToUser, sendPushToUsers } = await import('@/lib/notifications/send')

describe('envoi des notifications push', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_VAPID_PUBLIC_KEY', 'pub')
    vi.stubEnv('VAPID_PRIVATE_KEY', 'priv')
    vi.stubEnv('VAPID_SUBJECT', 'mailto:test@example.com')
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service')
    sendNotification.mockReset().mockResolvedValue({ statusCode: 201 })
    setVapidDetails.mockClear()
    selectIn.mockReset().mockResolvedValue({ data: subs, error: null })
    inFn.mockReset().mockResolvedValue({ error: null })
    deleteFn.mockClear()
  })

  it('envoie à chaque abonnement de la personne, en JSON { title, body, url }', async () => {
    await sendPushToUser('u1', { title: 'Commande acceptée', body: 'La boutique prépare votre commande', url: '/orders/o1' })
    expect(selectIn).toHaveBeenCalledWith('user_id', ['u1'])
    expect(setVapidDetails).toHaveBeenCalledWith('mailto:test@example.com', 'pub', 'priv')
    expect(sendNotification).toHaveBeenCalledTimes(2)
    const [sub, payload] = sendNotification.mock.calls[0]
    expect(sub).toEqual({ endpoint: 'https://push.example/1', keys: { p256dh: 'a', auth: 'b' } })
    expect(JSON.parse(payload)).toEqual({ title: 'Commande acceptée', body: 'La boutique prépare votre commande', url: '/orders/o1' })
  })

  it('supprime un abonnement expiré (410 ou 404)', async () => {
    sendNotification.mockRejectedValueOnce(Object.assign(new Error('Gone'), { statusCode: 410 }))
    await sendPushToUser('u1', { title: 't', body: 'b' })
    expect(deleteFn).toHaveBeenCalled()
    expect(inFn).toHaveBeenCalledWith('id', ['s1'])
  })

  it('une autre erreur n’empêche pas les autres envois et ne supprime rien', async () => {
    sendNotification.mockRejectedValueOnce(Object.assign(new Error('boom'), { statusCode: 500 }))
    await expect(sendPushToUser('u1', { title: 't', body: 'b' })).resolves.toBeUndefined()
    expect(sendNotification).toHaveBeenCalledTimes(2)
    expect(deleteFn).not.toHaveBeenCalled()
  })

  it('ne fait rien (sans planter) si les clés manquent', async () => {
    vi.stubEnv('VAPID_PRIVATE_KEY', '')
    await expect(sendPushToUsers(['u1'], { title: 't', body: 'b' })).resolves.toBeUndefined()
    expect(sendNotification).not.toHaveBeenCalled()
  })
})
