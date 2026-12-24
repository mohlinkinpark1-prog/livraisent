import type { T } from '@/lib/i18n/core'

const dzd = new Intl.NumberFormat('fr-DZ', { maximumFractionDigits: 0 })

/** Formate un montant en dinars algériens entiers : 1500 → « 1 500 DA » (« 1 500 دج » avec la traduction arabe). */
export function formatDzd(amount: number, t?: T): string {
  if (!Number.isInteger(amount)) {
    throw new Error(`Montant en dinars non entier : ${amount}`)
  }
  return `${dzd.format(amount)} ${t ? t('DA') : 'DA'}`
}
