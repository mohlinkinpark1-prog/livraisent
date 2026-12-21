/** Espace privé des tickets de caisse des livraisons libres avec achats. */
export const RECEIPTS_BUCKET = 'errand-receipts'

/** Chemin du ticket : « {id de la commande}/ticket » (même règle que la base). */
export function receiptPath(orderId: string): string {
  return `${orderId}/ticket`
}

/** Achats encore à saisir : course avec budget, pas encore de montant. */
export function needsPurchase(order: { purchase_budget_dzd?: number | null; purchase_amount_dzd?: number | null }): boolean {
  return order.purchase_budget_dzd != null && order.purchase_amount_dzd == null
}
