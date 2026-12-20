import { describe, expect, it } from 'vitest'
import { parseSignIn, parseSignUp, safeNextPath } from '@/lib/auth/validation'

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
    expect(r).toEqual({ ok: true, data: { email: 'karim@test.dz', password: 'motdepasse1', full_name: 'Karim', phone: '0555123456' } })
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
