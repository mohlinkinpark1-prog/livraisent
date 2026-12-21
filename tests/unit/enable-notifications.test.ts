import { describe, expect, it } from 'vitest'
import { BRAVE_PUSH_HELP, isBrave } from '@/components/notifications/EnableNotifications'

describe('détection de Brave pour les notifications', () => {
  it('reconnaît Brave', async () => {
    const nav = { brave: { isBrave: async () => true } } as unknown as Navigator
    expect(await isBrave(nav)).toBe(true)
  })
  it('les autres navigateurs ne sont pas Brave', async () => {
    expect(await isBrave({} as Navigator)).toBe(false)
  })
  it('explique le réglage à activer', () => {
    expect(BRAVE_PUSH_HELP).toContain('brave://settings/privacy')
  })
})
