import { describe, expect, it } from 'vitest'
import { parseGuest, parseSignIn, parseSignUp, safeNextPath, signupDestination } from '@/lib/auth/validation'

describe('safeNextPath', () => {
  it('garde un chemin interne', () => {
    expect(safeNextPath('/boutique/orders?x=1')).toBe('/boutique/orders?x=1')
  })
  it('refuse les redirections externes', () => {
    expect(safeNextPath('https://pirate.example')).toBe('/')
    expect(safeNextPath('//pirate.example')).toBe('/')
    expect(safeNextPath('/\\pirate.example')).toBe('/')
    expect(safeNextPath(null)).toBe('/')
  })
})

describe('parseSignUp', () => {
  const form = (o: Record<string, string>) => {
    const f = new FormData()
    for (const [k, v] of Object.entries(o)) f.set(k, v)
    return f
  }

  it('accepte une inscription valide et normalise le téléphone', () => {
    const r = parseSignUp(form({ email: 'Karim@Test.dz ', password: 'motdepasse1', full_name: ' Karim ', phone: '0555 12 34 56' }))
    expect(r).toEqual({ ok: true, data: { intent: 'client', email: 'karim@test.dz', password: 'motdepasse1', full_name: 'Karim', phone: '0555123456' } })
  })
  it('choix livreur ou boutique ; une valeur inconnue (ex. admin) devient client', () => {
    const base = { email: 'a@b.dz', password: 'motdepasse1', full_name: 'A', phone: '' }
    expect(parseSignUp(form({ ...base, intent: 'livreur' })).ok && (parseSignUp(form({ ...base, intent: 'livreur' })) as { data: { intent: string } }).data.intent).toBe('livreur')
    const admin = parseSignUp(form({ ...base, intent: 'admin' }))
    expect(admin.ok && admin.data.intent).toBe('client')
  })
  it('après inscription, chacun va au bon endroit', () => {
    expect(signupDestination('livreur', '/')).toBe('/livreur')
    expect(signupDestination('boutique', '/')).toBe('/boutique')
    expect(signupDestination('client', '/cart')).toBe('/cart')
  })
  it('invité : nom et téléphone obligatoires', () => {
    expect(parseGuest(form({ full_name: 'Fouzi', phone: '0661 22 33 44' }))).toEqual({ ok: true, data: { full_name: 'Fouzi', phone: '0661223344' } })
    expect(parseGuest(form({ full_name: 'Fouzi', phone: '' })).ok).toBe(false)
    expect(parseGuest(form({ full_name: '', phone: '0661223344' })).ok).toBe(false)
  })
  it('le téléphone est facultatif', () => {
    const r = parseSignUp(form({ email: 'a@b.dz', password: 'motdepasse1', full_name: 'A', phone: '' }))
    expect(r.ok && r.data.phone).toBeNull()
  })
  it('refuse un mot de passe trop court, en français', () => {
    const r = parseSignUp(form({ email: 'a@b.dz', password: 'court', full_name: 'A', phone: '' }))
    expect(r).toEqual({ ok: false, error: 'Le mot de passe doit contenir au moins 8 caractères' })
  })
  it('refuse un téléphone non algérien', () => {
    const r = parseSignUp(form({ email: 'a@b.dz', password: 'motdepasse1', full_name: 'A', phone: '0123' }))
    expect(r).toEqual({ ok: false, error: 'Numéro de téléphone invalide (ex. 0555123456)' })
  })
  it('refuse un email invalide', () => {
    const r = parseSignIn(form({ email: 'pas-un-email', password: 'x' }))
    expect(r).toEqual({ ok: false, error: 'Adresse email invalide' })
  })
})
