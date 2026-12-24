import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('next/headers', () => ({ headers: vi.fn() }))
const redirect = vi.fn()
vi.mock('next/navigation', () => ({ redirect }))
const verifyOtp = vi.fn()
const updateUser = vi.fn()
const signOut = vi.fn()
vi.mock('@/lib/supabase/server', () => ({
  createServerSupabase: async () => ({
    auth: { verifyOtp, updateUser, signOut, getClaims: async () => ({ data: { claims: { sub: 'u1' } } }) },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { role: 'boutique' } }) }) }) }),
  }),
}))
const { setNewPassword } = await import('@/app/(auth)/actions')
const form = (password: string) => {
  const f = new FormData()
  f.set('token', 'abc')
  f.set('password', password)
  return f
}

describe('nouveau mot de passe', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    verifyOtp.mockResolvedValue({ error: null })
    updateUser.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null })
  })

  it('enregistre, ferme les autres appareils et ouvre l’espace du compte', async () => {
    await setNewPassword(undefined, form('nouveau-mot'))
    expect(verifyOtp).toHaveBeenCalledWith({ type: 'recovery', token_hash: 'abc' })
    expect(updateUser).toHaveBeenCalledWith({ password: 'nouveau-mot' })
    expect(signOut).toHaveBeenCalledWith({ scope: 'others' })
    expect(redirect).toHaveBeenCalledWith('/boutique')
  })

  it('ne consomme pas le lien pour un mot de passe trop court', async () => {
    expect((await setNewPassword(undefined, form('court')))?.error).toMatch(/8 caractères/)
    expect(verifyOtp).not.toHaveBeenCalled()
  })

  it('refuse un lien périmé', async () => {
    verifyOtp.mockResolvedValue({ error: { code: 'otp_expired' } })
    expect((await setNewPassword(undefined, form('nouveau-mot')))?.error).toMatch(/plus valable/)
    expect(updateUser).not.toHaveBeenCalled()
  })

  it('après un mot de passe trop faible, on peut réessayer avec le même lien', async () => {
    updateUser.mockResolvedValueOnce({ data: { user: null }, error: { code: 'weak_password' } })
    const state = await setNewPassword(undefined, form('12345678'))
    expect(state).toEqual({ error: 'Mot de passe trop faible', verified: true })
    await setNewPassword(state, form('nouveau-mot'))
    expect(verifyOtp).toHaveBeenCalledOnce()
    expect(redirect).toHaveBeenCalled()
  })
})
