import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
const redirect = vi.fn()
vi.mock('next/navigation', () => ({ redirect }))
const rpc = vi.fn()
const signInWithPassword = vi.fn()
const updateUser = vi.fn()
const signOut = vi.fn()
const update = vi.fn()
let current: { phone: string | null } = { phone: null }
vi.mock('@/lib/supabase/server', () => ({
  createServerSupabase: async () => ({
    auth: { getClaims: async () => ({ data: { claims: { sub: 'u1', email: 'a@b.dz' } } }), signInWithPassword, updateUser, signOut },
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: current }) }) }),
      update: (v: unknown) => {
        update(v)
        return { eq: () => ({ select: async () => ({ data: [{ id: 'u1' }], error: null }) }) }
      },
    }),
    rpc,
  }),
}))

const { changeMyPassword, deleteMyAccount, updateMyProfile } = await import('@/app/actions/account')

describe('mon compte', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '')
    current = { phone: null }
    rpc.mockResolvedValue({ error: null })
    signInWithPassword.mockResolvedValue({ error: null })
    updateUser.mockResolvedValue({ error: null })
  })

  it('enregistre un nom et un numéro nettoyés', async () => {
    expect(await updateMyProfile({ fullName: ' Amine ', phone: '0555 12 34 56' })).toEqual({})
    expect(update).toHaveBeenCalledWith({ full_name: 'Amine', phone: '0555123456' })
  })

  it('refuse un numéro faux, ou d’effacer un numéro déjà donné', async () => {
    expect((await updateMyProfile({ fullName: 'A', phone: '12' })).error).toMatch(/invalide/)
    current = { phone: '0555123456' }
    expect((await updateMyProfile({ fullName: 'A', phone: '' })).error).toMatch(/invalide/)
    expect(update).not.toHaveBeenCalled()
  })

  it('change le mot de passe seulement si l’ancien est bon', async () => {
    expect((await changeMyPassword('x', 'court')).error).toMatch(/8 caractères/)
    signInWithPassword.mockResolvedValue({ error: { code: 'invalid_credentials' } })
    expect(await changeMyPassword('faux', 'nouveau-mot')).toEqual({ error: 'Mot de passe actuel incorrect' })
    expect(updateUser).not.toHaveBeenCalled()
    signInWithPassword.mockResolvedValue({ error: null })
    expect(await changeMyPassword('bon', 'nouveau-mot')).toEqual({})
  })

  it('supprime puis déconnecte, sauf si la base refuse', async () => {
    rpc.mockResolvedValue({ error: { code: 'P0001', message: 'Ce compte a une commande en cours' } })
    expect(await deleteMyAccount()).toEqual({ error: 'Ce compte a une commande en cours' })
    expect(signOut).not.toHaveBeenCalled()
    rpc.mockResolvedValue({ error: null })
    await deleteMyAccount()
    expect(signOut).toHaveBeenCalled()
    expect(redirect).toHaveBeenCalledWith('/')
  })
})
