import { DOMAINS, type Data, type Domain, type Fmt, type Win } from './kpis';

export type Series = { label: string; color: string; points: { x: string; y: number | null }[] };
export type Slice = { label: string; value: number; color: string };
export type ChartDef = {
  id: string; domain: Domain; label: string; info: string; kind: 'line' | 'bar' | 'donut'; fmt?: Fmt; adminOnly?: boolean;
  needs?: (keyof Data)[]; series?: (d: Data, w: Win) => Series[]; slices?: (d: Data, w: Win) => Slice[];
};
type Row = Record<string, unknown>;

const DAY = 864e5;
const C = { blue: '#3d55e0', amber: '#f59e0b', emerald: '#10b981', red: '#ef4444', violet: '#8b5cf6', cyan: '#06b6d4', slate: '#94a3b8', orange: '#f97316' };
const t = (v: unknown) => (v ? new Date(String(v)).getTime() : NaN);
const inB = (v: unknown, b: { from: number; to: number }) => { const x = t(v); return x >= b.from && x < b.to; };
const sum = (rows: Row[], k: string) => rows.reduce((s, r) => s + (Number(r[k]) || 0), 0);

// Découpe la période en jours, semaines ou mois selon sa longueur.
export function buckets(w: Win) {
  const days = (w.to - w.from) / DAY;
  const step = days <= 35 ? 1 : days <= 100 ? 7 : 30;
  const out: { from: number; to: number; label: string }[] = [];
  for (let from = w.from; from < w.to; from += step * DAY) {
    const d = new Date(from);
    out.push({ from, to: Math.min(from + step * DAY, w.to), label: step === 30 ? d.toLocaleDateString('fr-FR', { month: 'short' }) : d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }) });
  }
  return out;
}
const count = (rows: Row[], key: string, w: Win, f: (r: Row) => boolean = () => true): Series['points'] => buckets(w).map(b => ({ x: b.label, y: rows.filter(r => inB(r[key], b) && f(r)).length }));
const group = (rows: Row[], key: string, palette: Record<string, [string, string]>): Slice[] => {
  const m = new Map<string, number>(); rows.forEach(r => { const k = String(r[key] ?? '—'); m.set(k, (m.get(k) ?? 0) + 1); });
  return [...m.entries()].map(([k, value]) => ({ label: palette[k]?.[0] ?? k, value, color: palette[k]?.[1] ?? C.slate })).sort((a, b) => b.value - a.value);
};
const inWin = (rows: Row[], key: string, w: Win) => rows.filter(r => inB(r[key], w));

export const CHARTS: ChartDef[] = [
  { id: 'ch_activite', domain: 'prospection', label: 'Activité de prospection', kind: 'line', info: 'Appels et messages envoyés, période par période.', series: (d, w) => [
    { label: 'Appels', color: C.blue, points: count(d.interactions, 'date_heure', w, r => r.type === 'Appel') },
    { label: 'Messages', color: C.amber, points: count(d.interactions, 'date_heure', w, r => ['Email', 'WhatsApp', 'SMS', 'Facebook', 'Instagram'].includes(String(r.type))) }] },
  { id: 'ch_contacts', domain: 'prospection', label: 'Nouveaux contacts', kind: 'bar', info: 'Contacts ajoutés au CRM, période par période.', series: (d, w) => [{ label: 'Nouveaux contacts', color: C.blue, points: count(d.contacts, 'created_at', w) }] },
  { id: 'ch_canaux', domain: 'prospection', label: 'Échanges par canal', kind: 'donut', info: 'Répartition des échanges de la période selon le canal utilisé.', slices: (d, w) => group(inWin(d.interactions, 'date_heure', w), 'type', { Appel: ['Appel', C.blue], Email: ['Email', C.violet], WhatsApp: ['WhatsApp', C.emerald], SMS: ['SMS', C.amber], Facebook: ['Facebook', C.cyan], Instagram: ['Instagram', C.red] }) },
  { id: 'ch_resultats', domain: 'prospection', label: 'Résultats des échanges', kind: 'donut', info: 'Ce qu\'ont donné vos échanges : pas de réponse, répondu, intéressé…', slices: (d, w) => group(inWin(d.interactions, 'date_heure', w), 'resultat', { 'Pas de réponse': ['Pas de réponse', C.slate], Répondu: ['Répondu', C.blue], Intéressé: ['Intéressé', C.emerald], 'Non intéressé': ['Non intéressé', C.red], Relance: ['Relance', C.amber] }) },
  { id: 'ch_statuts', domain: 'prospection', label: 'Contacts par statut', kind: 'donut', info: 'Où en sont vos contacts : nouveaux, en cours, convertis, perdus.', slices: d => group(d.contacts, 'statut', { Nouveau: ['Nouveau', C.blue], 'En cours': ['En cours', C.amber], Converti: ['Converti', C.emerald], Perdu: ['Perdu', C.red] }) },
  { id: 'ch_ca', domain: 'clients', adminOnly: true, label: 'Facturé et encaissé', kind: 'line', fmt: 'eur', needs: ['factures'], info: 'Montants facturés (HT) et encaissés (TTC), période par période.', series: (d, w) => {
    const bs = buckets(w);
    return [
      { label: 'Facturé (HT)', color: C.blue, points: bs.map(b => ({ x: b.label, y: sum(d.factures.filter(r => inB(r.date_emission ?? r.created_at, b) && !['brouillon', 'annulee'].includes(String(r.statut))), 'total_ht') })) },
      { label: 'Encaissé (TTC)', color: C.emerald, points: bs.map(b => ({ x: b.label, y: sum(d.factures.filter(r => r.statut === 'payee' && inB(r.paid_at, b)), 'total_ttc') })) }];
  } },
  { id: 'ch_clients', domain: 'clients', adminOnly: true, label: 'Clients par statut', kind: 'donut', needs: ['clients'], info: 'Prospects, négociations, clients actifs et résiliés.', slices: d => group(d.clients, 'statut', { client: ['Client', C.emerald], en_negociation: ['En négociation', C.amber], prospect: ['Prospect', C.blue], resilie: ['Résilié', C.red] }) },
  { id: 'ch_factures', domain: 'clients', adminOnly: true, label: 'Factures par statut', kind: 'donut', needs: ['factures'], info: 'Brouillons, envoyées, payées, en retard ou annulées.', slices: d => group(d.factures, 'statut', { payee: ['Payée', C.emerald], envoyee: ['Envoyée', C.blue], en_retard: ['En retard', C.red], brouillon: ['Brouillon', C.slate], annulee: ['Annulée', C.orange] }) },
  { id: 'ch_origine', domain: 'croissance', adminOnly: true, label: 'Inbound / outbound', kind: 'donut', needs: ['contacts'], info: 'D\'où viennent vos nouveaux prospects : ils vous contactent (inbound) ou vous les contactez (outbound).', slices: (d, w) => group(inWin(d.contacts, 'created_at', w).map(r => ({ ...r, origine: r.origine === 'inbound' ? 'inbound' : 'outbound' })), 'origine', { inbound: ['Inbound', C.emerald], outbound: ['Outbound', C.blue] }) },
  { id: 'ch_pub', domain: 'croissance', adminOnly: true, label: 'Dépenses publicitaires', kind: 'bar', fmt: 'eur', needs: ['adStats'], info: 'Budget dépensé en publicité, période par période.', series: (d, w) => [{ label: 'Dépenses', color: C.orange, points: buckets(w).map(b => ({ x: b.label, y: sum(d.adStats.filter(r => inB(r.date, b)), 'cout') })) }] },
  { id: 'ch_geo', domain: 'croissance', adminOnly: true, label: 'Citations dans les IA', kind: 'line', fmt: 'pct', needs: ['geo'], info: 'Part des relevés GEO où WebFitYou est cité par une IA. Les périodes sans relevé restent vides.', series: (d, w) => [{ label: 'Taux de citation', color: C.violet, points: buckets(w).map(b => { const x = d.geo.filter(r => r.type === 'geo' && inB(r.date, b)); return { x: b.label, y: x.length ? (x.filter(r => r.cite).length / x.length) * 100 : null }; }) }] },
];
export const CHART_DOMAINS = DOMAINS;
