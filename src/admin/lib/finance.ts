export const ENTITIES = {
  webfityou: "WebFitYou · microentreprise",
  "digital-ia": "Digital IA · SASU",
};
export type Entity = keyof typeof ENTITIES;
export type Scope = Entity | "all";
export type Movement = {
  id: string;
  legal_entity: Entity;
  date_paiement: string;
  libelle: string;
  montant_cents: number;
  side: "credit" | "debit";
  revenue_ht_cents: number | null;
  revenue_note: string | null;
  internal_transfer: boolean;
};
export const money = (cents: number) =>
  new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(
    cents / 100,
  );
export function totals(rows: Movement[]) {
  const external = rows.filter((r) => !r.internal_transfer);
  const income = external
    .filter((r) => r.side === "credit")
    .reduce((n, r) => n + r.montant_cents, 0);
  const expense = external
    .filter((r) => r.side === "debit")
    .reduce((n, r) => n + r.montant_cents, 0);
  return { income, expense, net: income - expense };
}
export function vatProgress(
  rows: Movement[],
  adjustment: number,
  limit: number | null,
) {
  const credits = rows.filter(
    (r) =>
      r.legal_entity === "webfityou" &&
      r.side === "credit" &&
      !r.internal_transfer,
  );
  const revenue =
    credits.reduce((n, r) => n + (r.revenue_ht_cents ?? 0), 0) + adjustment;
  return {
    revenue,
    pending: credits.filter((r) => r.revenue_ht_cents === null).length,
    remaining: limit === null ? null : limit - revenue,
    percent: limit ? Math.max(0, Math.min(100, (revenue / limit) * 100)) : 0,
  };
}
