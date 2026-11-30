// État de paiement d'un devis, d'après les factures qui lui sont rattachées.
export type FactureLiee = { numero: string; statut: string; total_ttc: number };

export function paiementDevis(totalTtc: number, factures: FactureLiee[] = []): string | null {
  const paye = factures.filter(f => f.statut === 'payee').reduce((s, f) => s + f.total_ttc, 0);
  if (!paye) return null;
  return paye >= totalTtc ? 'Payé' : `Payé en partie (${(paye / 100).toLocaleString('fr-FR')} €)`;
}
