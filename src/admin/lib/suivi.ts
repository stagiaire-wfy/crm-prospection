// Pilotage clients : tout ce qu'il faut faire (facturer, relancer, renouveler) calculé à partir des données du CRM.
import { supabase } from '../../lib/supabase';

export const QONTO_APP = 'https://app.qonto.com';

export type FactureRow = {
  legal_entity: 'webfityou' | 'digital-ia';
  id: string; client_id: string; numero: string; objet: string | null; date_emission: string; date_echeance: string;
  statut: string; total_ttc: number; avoir_ttc: number; paid_at: string | null; qonto_url: string | null;
};
export type Abo = {
  id: string; client_id: string; montant_ht: number; date_debut: string; date_fin: string | null;
  statut: string; jour_facturation: number | null; libelle: string | null;
};
export type ClientLite = { id: string; prenom: string; nom: string; entreprise: string | null; email: string; statut: string };
export type RappelRow = { id: string; client_id: string; due_date: string; note: string; type_document: string; document_id: string };
type DevisRow = { id: string; client_id: string; numero: string; statut: string; total_ttc: number; date_emission: string; qonto_url: string | null };
type ContratRow = { id: string; client_id: string; numero: string; titre: string; statut: string; date_fin: string | null };

export type TodoKind = 'relance' | 'retard' | 'facturer' | 'devis' | 'echeance';
export type Todo = {
  key: string; kind: TodoKind; clientId: string; title: string; detail: string; date: string;
  montant?: number; url?: string | null; rappelId?: string; documentId?: string;
};

/** Date locale au format AAAA-MM-JJ. */
export const isoDay = (d: Date = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const addDays = (days: number, from: Date = new Date()) => {
  const d = new Date(from);
  d.setDate(d.getDate() + days);
  return isoDay(d);
};
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000);
export const euros = (cents: number) =>
  (cents / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: cents % 100 ? 2 : 0 });
export const dateFr = (d: string) => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
export const clientName = (c?: ClientLite) => (c ? c.entreprise || `${c.prenom} ${c.nom}`.trim() : 'Client');

export const isDue = (f: FactureRow) => f.statut === 'envoyee' || f.statut === 'en_retard';
export const isLate = (f: FactureRow, today = isoDay()) => isDue(f) && f.date_echeance < today;
export const isRunning = (a: Abo, today = isoDay()) => a.statut === 'actif' && (!a.date_fin || a.date_fin >= today);

/** Prochaines dates de facturation non couvertes par une facture (mois en cours et suivant). */
export function pendingBilling(abo: Abo, factures: FactureRow[], now = new Date()): string[] {
  if (abo.statut !== 'actif' || !abo.jour_facturation) return [];
  const dates: string[] = [];
  for (const offset of [0, 1]) {
    const date = isoDay(new Date(now.getFullYear(), now.getMonth() + offset, abo.jour_facturation));
    if (date < abo.date_debut || (abo.date_fin && date > abo.date_fin)) continue;
    const billed = factures.some(f => f.client_id === abo.client_id && f.statut !== 'annulee' && f.date_emission.slice(0, 7) === date.slice(0, 7));
    if (!billed) dates.push(date);
  }
  return dates;
}

export type Suivi = {
  clients: Map<string, ClientLite>; factures: FactureRow[]; abonnements: Abo[]; rappels: RappelRow[];
  todos: Todo[]; syncedAt: string | null;
};

export async function loadSuivi(): Promise<Suivi> {
  const results = await Promise.all([
    supabase.from('clients').select('id, prenom, nom, entreprise, email, statut'),
    supabase.from('factures').select('id, legal_entity, client_id, numero, objet, date_emission, date_echeance, statut, total_ttc, avoir_ttc, paid_at, qonto_url').order('date_emission', { ascending: false }),
    supabase.from('abonnements').select('id, client_id, montant_ht, date_debut, date_fin, statut, jour_facturation, libelle'),
    supabase.from('rappels').select('id, client_id, due_date, note, type_document, document_id').eq('statut', 'en_attente').order('due_date'),
    supabase.from('devis').select('id, client_id, numero, statut, total_ttc, date_emission, qonto_url').eq('statut', 'envoye'),
    supabase.from('contrats').select('id, client_id, numero, titre, statut, date_fin').not('date_fin', 'is', null),
    supabase.from('qonto_sync_state').select('synced_at').eq('legal_entity','webfityou').maybeSingle(),
  ]);
  const failed = results.find(r => r.error);
  if (failed?.error) throw new Error(failed.error.message);
  const [c, f, a, r, d, k, s] = results;

  const clients = new Map(((c.data ?? []) as ClientLite[]).map(x => [x.id, x]));
  const factures = (f.data ?? []) as FactureRow[];
  const abonnements = (a.data ?? []) as Abo[];
  const rappels = (r.data ?? []) as RappelRow[];
  const today = isoDay();
  const todos: Todo[] = [];
  const name = (id: string) => clientName(clients.get(id));

  for (const x of rappels) {
    const date = isoDay(new Date(x.due_date));
    todos.push({ key: `r-${x.id}`, kind: 'relance', clientId: x.client_id, title: name(x.client_id), detail: x.note || 'Relance prévue', date, rappelId: x.id });
  }
  for (const x of factures.filter(x => isLate(x))) {
    todos.push({ key: `f-${x.id}`, kind: 'retard', clientId: x.client_id, title: name(x.client_id), detail: `${x.numero} impayée depuis ${daysBetween(x.date_echeance, today)} j`, date: x.date_echeance, montant: x.total_ttc, url: x.qonto_url, documentId: x.id });
  }
  for (const x of abonnements) {
    for (const date of pendingBilling(x, factures)) {
      if (date > addDays(7)) continue;
      todos.push({ key: `a-${x.id}-${date}`, kind: 'facturer', clientId: x.client_id, title: name(x.client_id), detail: `Facture à émettre · ${x.libelle ?? 'Abonnement'}`, date, montant: x.montant_ht, url: QONTO_APP });
    }
    if (x.statut === 'actif' && x.date_fin && x.date_fin <= addDays(60)) {
      todos.push({ key: `e-${x.id}`, kind: 'echeance', clientId: x.client_id, title: name(x.client_id), detail: x.date_fin < today ? 'Abonnement arrivé à échéance : à renouveler ou clôturer' : `Fin d'abonnement dans ${daysBetween(today, x.date_fin)} j`, date: x.date_fin, montant: x.montant_ht });
    }
  }
  for (const x of (d.data ?? []) as DevisRow[]) {
    if (daysBetween(x.date_emission, today) < 5) continue;
    todos.push({ key: `d-${x.id}`, kind: 'devis', clientId: x.client_id, title: name(x.client_id), detail: `Devis ${x.numero} sans réponse depuis ${daysBetween(x.date_emission, today)} j`, date: x.date_emission, montant: x.total_ttc, url: x.qonto_url, documentId: x.id });
  }
  for (const x of (k.data ?? []) as ContratRow[]) {
    if (x.statut === 'resilie' || !x.date_fin || x.date_fin > addDays(60)) continue;
    todos.push({ key: `k-${x.id}`, kind: 'echeance', clientId: x.client_id, title: name(x.client_id), detail: `Contrat ${x.numero} : échéance`, date: x.date_fin });
  }

  todos.sort((x, y) => x.date.localeCompare(y.date));
  return { clients, factures, abonnements, rappels, todos, syncedAt: (s.data as { synced_at: string } | null)?.synced_at ?? null };
}

/** Éléments à traiter aujourd'hui (les éléments futurs restent « à venir »). */
export const isActionable = (t: Todo, today = isoDay()) => t.kind === 'echeance' || t.date <= today;

export async function planRelance(input: { clientId: string; date: string; note: string; type?: 'client' | 'facture' | 'devis'; documentId?: string }) {
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new Error('Session expirée.');
  const due = new Date(`${input.date}T09:00:00`);
  const { error } = await supabase.from('rappels').insert([{
    type_document: input.type ?? 'client', document_id: input.documentId ?? input.clientId, client_id: input.clientId,
    delai_jours: Math.max(0, daysBetween(isoDay(), input.date)), reference_date: new Date().toISOString(),
    due_date: due.toISOString(), note: input.note, created_by: data.user.id,
  }]);
  if (error) throw new Error(error.message);
}

export async function closeRelance(id: string) {
  const { error } = await supabase.from('rappels').update({ statut: 'fait' }).eq('id', id);
  if (error) throw new Error(error.message);
}

export async function syncQonto() {
  const { data, error } = await supabase.functions.invoke('qonto-sync');
  if (error) {
    const body = await (error as { context?: Response }).context?.json?.().catch(() => null);
    throw new Error(body?.error ?? error.message);
  }
  return data as { nouveaux_clients: number; factures: number; devis: number; ignores?: string[] };
}
