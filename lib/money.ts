const dzd = new Intl.NumberFormat('fr-DZ', { maximumFractionDigits: 0 })

/** Formate un montant en dinars algériens entiers : 1500 → « 1 500 DA ». */
export function formatDzd(amount: number): string {
  if (!Number.isInteger(amount)) {
    throw new Error(`Montant en dinars non entier : ${amount}`)
  }
  return `${dzd.format(amount)} DA`
}
