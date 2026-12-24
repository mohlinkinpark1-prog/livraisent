import { createHmac } from 'node:crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
const rpc = vi.fn()
const saved = vi.fn()
const upsert = vi.fn((row: unknown) => ({ select: () => saved(row) }))
const askForPhone = vi.fn()
const sendPasswordLinks = vi.fn()
vi.mock('@/lib/whatsapp-password', () => ({ sendPasswordLinks }))
const sendTracking = vi.fn()
vi.mock('@/lib/whatsapp-tracking', () => ({ sendTracking }))
vi.mock('@/lib/whatsapp-send', () => ({ askForPhone }))
/** Lectures : `rows` par table ; `update` note ce qui est rangé. */
const rows: Record<string, unknown[]> = {}
const update = vi.fn()
const read = (table: string) => {
  const q: Record<string, unknown> = { then: (ok: (r: unknown) => unknown) => ok({ data: rows[table] ?? [], error: null }) }
  for (const k of ['select', 'eq', 'is', 'gte', 'order', 'limit', 'or']) q[k] = () => q
  return q
}
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    rpc,
    from: (table: string) => ({ upsert, select: () => read(table), update: (v: unknown) => ({ in: async (_: string, ids: string[]) => (update(v, ids), { error: null }) }) }),
  }),
}))
const notifyLater = vi.fn()
const notifyWhatsappMessage = vi.fn()
vi.mock('@/lib/notifications/whatsapp', () => ({ notifyWhatsappMessage }))
vi.mock('@/lib/notifications/later', () => ({ notifyLater }))

const { GET, POST } = await import('@/app/api/whatsapp/route')
const { messagesIn, summaryOf } = await import('@/lib/whatsapp-webhook')

const WASSALLI = { whatsapp: '213671777134', metaId: '1538208236043922' }
const confirmationsIn = (payload: unknown) => messagesIn(payload, WASSALLI).flatMap((m) => m.confirmation ?? [])
const URL_ = 'https://x.dz/api/whatsapp'
const message = (from: string | undefined, body: string) => ({ entry: [{ changes: [{ value: { messages: [{ from, type: 'text', text: { body } }] } }] }] })
/** Message complet, tel que Meta l'envoie. */
const full = (m: object, to = '213 671-77-71-34') => ({
  entry: [{ changes: [{ value: { metadata: { display_phone_number: to }, contacts: [{ wa_id: '213555667788', profile: { name: 'Amina' } }], messages: [{ id: 'wamid.1', from: '213555667788', timestamp: '1798070000', ...m }] } }] }],
})
const post = (payload: unknown, secret = 's3cret') => {
  const body = JSON.stringify(payload)
  const sig = `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`
  return POST(new Request(URL_, { method: 'POST', body, headers: { 'x-hub-signature-256': sig } }))
}

describe('webhook WhatsApp', () => {
  beforeEach(() => {
    vi.stubEnv('WHATSAPP_APP_SECRET', 's3cret')
    vi.stubEnv('WHATSAPP_VERIFY_TOKEN', 'mot')
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service')
    rpc.mockReset().mockResolvedValue({ data: ['o1'], error: null })
    notifyLater.mockReset()
    notifyWhatsappMessage.mockReset()
    upsert.mockClear()
    update.mockReset()
    askForPhone.mockReset().mockResolvedValue(true)
    sendPasswordLinks.mockReset().mockResolvedValue(true)
    sendTracking.mockReset().mockResolvedValue(true)
    rows.orders = []
    rows.whatsapp_messages = []
    saved.mockReset().mockResolvedValue({ data: [{ id: 'wamid.1' }], error: null })
  })

  it('lit le numéro garanti et la commande, en français et en arabe', () => {
    expect(confirmationsIn(message('213555667788', 'Je confirme ma commande n° 2222abcd. Mon numéro : 0555667788'))).toEqual([{ phone: '0555667788', refs: ['2222abcd'] }])
    expect(confirmationsIn(message('213555667788', 'أؤكّد طلبي رقم 2222ABCD. رقمي: 0555667788'))).toEqual([{ phone: '0555667788', refs: ['2222abcd'] }])
  })

  it('ignore le reste : autre pays, sans commande, numéro caché, statuts', () => {
    expect(confirmationsIn(message('33612345678', '2222abcd'))).toEqual([])
    expect(confirmationsIn(message('213555667788', 'Bonjour'))).toEqual([])
    expect(confirmationsIn(message(undefined, '2222abcd'))).toEqual([])
    expect(confirmationsIn({ entry: [{ changes: [{ value: { statuses: [] } }] }] })).toEqual([])
    expect(confirmationsIn(null)).toEqual([])
  })

  it('confirme et prévient le livreur', async () => {
    expect((await post(message('213555667788', 'commande n° 2222abcd'))).status).toBe(200)
    expect(rpc).toHaveBeenCalledWith('confirm_client_by_whatsapp', { p_phone: '0555667788', p_refs: ['2222abcd'] })
    expect(notifyLater).toHaveBeenCalledWith('client_confirmed', 'o1')
  })

  it('refuse un message qui ne vient pas de Meta', async () => {
    expect((await post(message('213555667788', '2222abcd'), 'autre')).status).toBe(401)
    expect((await POST(new Request(URL_, { method: 'POST', body: '{}' }))).status).toBe(401)
    vi.stubEnv('WHATSAPP_APP_SECRET', '')
    expect((await post(message('213555667788', '2222abcd'))).status).toBe(503)
    expect(rpc).not.toHaveBeenCalled()
  })

  it('demande à Meta de renvoyer si la base est indisponible', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'x' } })
    expect((await post(message('213555667788', '2222abcd'))).status).toBe(500)
  })

  it('répond à la vérification de Meta', async () => {
    const ok = await GET(new Request(`${URL_}?hub.mode=subscribe&hub.verify_token=mot&hub.challenge=42`))
    expect(await ok.text()).toBe('42')
    expect((await GET(new Request(`${URL_}?hub.mode=subscribe&hub.verify_token=non`))).status).toBe(403)
  })

  it('garde une question pour l’admin et le prévient', async () => {
    expect((await post(full({ type: 'text', text: { body: 'Vous livrez à Médéa ?' } }))).status).toBe(200)
    const row = { id: 'wamid.1', user_id: null, phone: '213555667788', name: 'Amina', body: 'Vous livrez à Médéa ?', sent_at: new Date(1798070000_000).toISOString() }
    expect(saved).toHaveBeenCalledWith({ ...row, handled_at: null })
    expect(notifyWhatsappMessage).toHaveBeenCalledWith(row)
    expect(rpc).not.toHaveBeenCalled()
  })

  it('une confirmation réussie est rangée sans déranger l’admin, une ratée l’attend', async () => {
    await post(full({ type: 'text', text: { body: 'commande n° 2222abcd' } }))
    expect(saved.mock.calls[0][0].handled_at).not.toBeNull()
    expect(notifyWhatsappMessage).not.toHaveBeenCalled()
    rpc.mockResolvedValue({ data: [], error: null })
    await post(full({ type: 'text', text: { body: 'commande n° 2222abcd' } }))
    expect(saved.mock.calls[1][0].handled_at).toBeNull()
    expect(notifyWhatsappMessage).toHaveBeenCalledOnce()
  })

  it('un message déjà reçu ne prévient pas deux fois', async () => {
    saved.mockResolvedValue({ data: [], error: null })
    await post(full({ type: 'text', text: { body: 'Bonjour' } }))
    expect(notifyWhatsappMessage).not.toHaveBeenCalled()
  })

  it('ne garde ni les réactions ni les messages d’un autre numéro de l’app', async () => {
    await post(full({ type: 'reaction' }))
    await post(full({ type: 'text', text: { body: 'Privé' } }, '213549000000'))
    expect(upsert).not.toHaveBeenCalled()
  })

  it('reconnaît le numéro de Wassalli à son identifiant Meta', async () => {
    const payload = full({ type: 'text', text: { body: 'Bonjour' } }, '0671777134')
    Object.assign(payload.entry[0].changes[0].value.metadata, { phone_number_id: WASSALLI.metaId })
    await post(payload)
    expect(upsert).toHaveBeenCalledOnce()
  })

  it('résume un appel sans texte ni numéro de client', () => {
    const line = summaryOf(full({ type: 'text', text: { body: 'Secret' } }), WASSALLI)
    expect(line).toBe('[whatsapp] vers …7134 (Wassalli) : 1 message(s), 0 statut(s)')
    expect(summaryOf(full({}, '213549000000'), WASSALLI)).toContain('…0000 (autre numéro)')
    expect(summaryOf(null, WASSALLI)).toBe('[whatsapp] rien de lisible')
  })

  it('nomme un message sans texte et accepte un numéro caché', () => {
    expect(messagesIn(full({ type: 'audio' }), WASSALLI)[0].inbox?.body).toBe('[Message vocal]')
    expect(messagesIn(full({ type: 'text', text: { body: 'Salut' }, from: undefined }), WASSALLI)[0].inbox).toMatchObject({ phone: null, name: 'Amina' })
  })

  const hidden = { from: undefined, from_user_id: 'DZ.1', type: 'text', text: { body: 'commande n° 2222abcd' } }
  const share = (origin: string, wa_id = '213555667788') => full({ id: 'wamid.2', from: undefined, from_user_id: 'DZ.1', type: 'contacts', contacts: [{ origin, phones: [{ phone: `+${wa_id}`, wa_id }] }] })

  it('numéro caché : demande au client de le partager, sans déranger l’admin', async () => {
    rows.orders = [{ id: 'o1' }]
    await post(full(hidden))
    expect(askForPhone).toHaveBeenCalledWith('DZ.1')
    expect(notifyWhatsappMessage).not.toHaveBeenCalled()
    askForPhone.mockResolvedValue(false)
    await post(full(hidden))
    expect(notifyWhatsappMessage).toHaveBeenCalledOnce()
  })

  it('ne demande rien sans commande à confirmer, ni deux fois', async () => {
    await post(full(hidden))
    rows.orders = [{ id: 'o1' }]
    await post(full({ ...hidden, text: { body: 'Bonjour' } }))
    saved.mockResolvedValue({ data: [], error: null })
    await post(full(hidden))
    expect(askForPhone).not.toHaveBeenCalled()
  })

  it('confirme la commande citée quand le client partage son numéro', async () => {
    rows.whatsapp_messages = [{ id: 'wamid.1', user_id: 'DZ.1', body: 'commande n° 2222abcd' }]
    expect((await post(share('contact_request'))).status).toBe(200)
    expect(rpc).toHaveBeenCalledWith('confirm_client_by_whatsapp', { p_phone: '0555667788', p_refs: ['2222abcd'] })
    expect(notifyLater).toHaveBeenCalledWith('client_confirmed', 'o1')
    expect(update).toHaveBeenCalledWith({ phone: '213555667788', handled_at: expect.any(String) }, ['wamid.1'])
    expect(upsert).not.toHaveBeenCalled()
  })

  it('un autre numéro que celui de la commande va à l’admin', async () => {
    rows.whatsapp_messages = [{ id: 'wamid.1', user_id: 'DZ.1', body: 'commande n° 2222abcd' }]
    rpc.mockResolvedValue({ data: [], error: null })
    await post(share('contact_request', '213666000000'))
    expect(update).toHaveBeenCalledWith({ phone: '213666000000' }, ['wamid.1'])
    expect(notifyWhatsappMessage).toHaveBeenCalledOnce()
  })

  it('mot de passe oublié : envoie le lien et range le message', async () => {
    await post(full({ type: 'text', text: { body: 'نسيت كلمة المرور' } }))
    expect(sendPasswordLinks).toHaveBeenCalledWith(expect.anything(), '213555667788', 'https://x.dz')
    expect(update).toHaveBeenCalledWith({ handled_at: expect.any(String) }, ['wamid.1'])
    expect(notifyWhatsappMessage).not.toHaveBeenCalled()
    sendPasswordLinks.mockResolvedValue(false)
    await post(full({ type: 'text', text: { body: 'J’ai oublié mon mot de passe' } }))
    expect(notifyWhatsappMessage).toHaveBeenCalledOnce()
  })

  it('mot de passe oublié avec un numéro caché : le demande, puis envoie le lien', async () => {
    await post(full({ ...hidden, text: { body: 'J’ai oublié mon mot de passe' } }))
    expect(askForPhone).toHaveBeenCalledWith('DZ.1')
    expect(sendPasswordLinks).not.toHaveBeenCalled()
    rows.whatsapp_messages = [{ id: 'wamid.1', user_id: 'DZ.1', body: 'J’ai oublié mon mot de passe' }]
    await post(share('contact_request'))
    expect(sendPasswordLinks).toHaveBeenCalledWith(expect.anything(), '213555667788', 'https://x.dz')
    expect(rpc).not.toHaveBeenCalled()
    expect(update).toHaveBeenCalledWith({ phone: '213555667788', handled_at: expect.any(String) }, ['wamid.1'])
  })

  it('commande à suivre : répond et range le message, sinon l’admin regarde', async () => {
    rpc.mockResolvedValue({ data: [], error: null })
    await post(full({ type: 'text', text: { body: 'أريد متابعة طلبي رقم 2222abcd.' } }))
    expect(sendTracking).toHaveBeenCalledWith(expect.anything(), '213555667788', ['2222abcd'])
    expect(update).toHaveBeenCalledWith({ handled_at: expect.any(String) }, ['wamid.1'])
    expect(notifyWhatsappMessage).not.toHaveBeenCalled()
    sendTracking.mockResolvedValue(false)
    await post(full({ type: 'text', text: { body: 'je veux suivre ma commande n° 2222abcd.' } }))
    expect(notifyWhatsappMessage).toHaveBeenCalledOnce()
  })

  it('commande à suivre avec un numéro caché : le demande, puis répond', async () => {
    const body = 'je veux suivre ma commande n° 2222abcd.'
    await post(full({ ...hidden, text: { body } }))
    expect(askForPhone).toHaveBeenCalledWith('DZ.1')
    rows.whatsapp_messages = [{ id: 'wamid.1', user_id: 'DZ.1', body }]
    rpc.mockResolvedValue({ data: [], error: null })
    await post(share('contact_request'))
    expect(sendTracking).toHaveBeenCalledWith(expect.anything(), '213555667788', ['2222abcd'])
    expect(update).toHaveBeenCalledWith({ phone: '213555667788', handled_at: expect.any(String) }, ['wamid.1'])
  })

  it('une carte de contact envoyée à la main ne confirme rien', async () => {
    rows.whatsapp_messages = [{ id: 'wamid.1', user_id: 'DZ.1', body: 'commande n° 2222abcd' }]
    await post(share('other'))
    expect(rpc).not.toHaveBeenCalled()
    expect(saved.mock.calls[0][0].body).toBe('[Contact]')
  })

  it('demande à Meta de renvoyer si le message n’a pas pu être gardé', async () => {
    saved.mockResolvedValue({ data: null, error: { message: 'x' } })
    expect((await post(full({ type: 'text', text: { body: 'Bonjour' } }))).status).toBe(500)
  })
})
