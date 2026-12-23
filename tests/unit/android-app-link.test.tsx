import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LocaleProvider } from '@/components/i18n/LocaleProvider'
import { AndroidAppLink } from '@/components/layout/AndroidAppLink'
import type { Locale } from '@/lib/i18n/core'

const native = vi.hoisted(() => ({ value: false }))
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => native.value } }))

const show = (locale: Locale) =>
  render(
    <LocaleProvider locale={locale}>
      <AndroidAppLink />
    </LocaleProvider>,
  )

describe('AndroidAppLink', () => {
  beforeEach(() => {
    native.value = false
  })
  it('mène à la page d’installation en français', () => {
    show('fr')
    expect(screen.getByRole('link', { name: /Application Android/ })).toHaveAttribute('href', '/decouvrir#application')
  })
  it('mène à la page d’installation en arabe', () => {
    show('ar')
    expect(screen.getByRole('link', { name: /تطبيق أندرويد/ })).toHaveAttribute('href', '/decouvrir/ar#application')
  })
  it('ne s’affiche pas dans l’application Android', () => {
    native.value = true
    show('fr')
    expect(screen.queryByRole('link')).toBeNull()
  })
})
