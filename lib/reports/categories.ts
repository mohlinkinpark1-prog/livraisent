/** Types de problème signalables (même liste que la contrainte de la table reports). */
export const REPORT_CATEGORIES = ['retard', 'colis', 'paiement', 'comportement', 'securite', 'autre'] as const
export type ReportCategory = (typeof REPORT_CATEGORIES)[number]

export const REPORT_LABELS: Record<ReportCategory, string> = {
  retard: 'Retard',
  colis: 'Colis abîmé ou manquant',
  paiement: 'Problème de paiement',
  comportement: 'Comportement',
  securite: 'Sécurité',
  autre: 'Autre',
}
