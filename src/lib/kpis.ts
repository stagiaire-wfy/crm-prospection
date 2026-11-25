import { supabase } from './supabase';
// Catalogue des indicateurs (KPI) du CRM. Chaque KPI sait se calculer sur une fenêtre de dates.
export type Domain = 'prospection' | 'clients' | 'croissance' | 'equipe';
export type Fmt = 'int' | 'pct' | 'eur' | 'hours' | 'dec';
export type Win = { from: number; to: number };
type Row = Record<string, unknown>;

export type Data = {
  contacts: Row[]; interactions: Row[]; taches: Row[]; relances: Row[]; sessions: Row[];
  clients: Row[]; abonnements: Row[]; factures: Row[]; devis: Row[]; contrats: Row[];
  adStats: Row[]; geo: Row[]; social: Row[]; editorial: Row[]; drafts: Row[];
  missing: Set<string>;
};

export type Kpi = {
  id: string; domain: Domain; label: string; info: string; fmt: Fmt;
  goodWhenUp: boolean; adminOnly?: boolean; snapshot?: boolean; needs?: (keyof Data)[];
  compute: (d: Data, w: Win) => number | null;
};

const t = (v: unknown) => (v ? new Date(String(v)).getTime() : NaN);
const inW = (v: unknown, w: Win) => { const x = t(v); return x >= w.from && x < w.to; };
const sum = (rows: Row[], k: string) => rows.reduce((s, r) => s + (Number(r[k]) || 0), 0);
const ratio = (a: number, b: number) => (b ? (a / b) * 100 : null);
const MESSAGES = ['Email', 'WhatsApp', 'SMS', 'Facebook', 'Instagram'];
const REPLIED = ['Répondu', 'Intéressé'];

const inter = (d: Data, w: Win) => d.interactions.filter(r => inW(r.date_heure, w));
const fact = (d: Data, w: Win) => d.factures.filter(r => inW(r.date_emission ?? r.created_at, w) && !['brouillon', 'annulee'].includes(String(r.statut)));
const ad = (d: Data, w: Win) => d.adStats.filter(r => inW(r.date, w));
const geo = (d: Data, w: Win) => d.geo.filter(r => inW(r.date, w));
const today = () => Date.now();

export const DOMAINS: Record<Domain, { label: string; chip: string }> = {
  prospection: { label: 'Prospection', chip: 'bg-blue-50 text-blue-700' },
  clients: { label: 'Clients & revenus', chip: 'bg-violet-50 text-violet-700' },
  croissance: { label: 'Croissance WebFitYou', chip: 'bg-orange-50 text-orange-700' },
  equipe: { label: 'Équipe', chip: 'bg-slate-100 text-slate-700' },
};

export const KPIS: Kpi[] = [
  // ── Prospection ──
  { id: 'p_contacts', domain: 'prospection', label: 'Nouveaux contacts', fmt: 'int', goodWhenUp: true, info: 'Contacts ajoutés au CRM sur la période (saisie, import ou prospection).', compute: (d, w) => d.contacts.filter(r => inW(r.created_at, w)).length },
  { id: 'p_contactes', domain: 'prospection', label: 'Contacts contactés', fmt: 'int', goodWhenUp: true, info: 'Nombre de contacts différents avec lesquels vous avez eu au moins un échange.', compute: (d, w) => new Set(inter(d, w).map(r => r.contact_id)).size },
  { id: 'p_echanges', domain: 'prospection', label: 'Échanges', fmt: 'int', goodWhenUp: true, info: 'Tous les appels et messages enregistrés sur la période.', compute: (d, w) => inter(d, w).length },
  { id: 'p_appels', domain: 'prospection', label: 'Appels', fmt: 'int', goodWhenUp: true, info: 'Appels téléphoniques enregistrés.', compute: (d, w) => inter(d, w).filter(r => r.type === 'Appel').length },
  { id: 'p_messages', domain: 'prospection', label: 'Messages envoyés', fmt: 'int', goodWhenUp: true, info: 'Emails, WhatsApp, SMS et messages sur les réseaux.', compute: (d, w) => inter(d, w).filter(r => MESSAGES.includes(String(r.type))).length },
  { id: 'p_reponses', domain: 'prospection', label: 'Réponses reçues', fmt: 'int', goodWhenUp: true, info: 'Échanges dont le résultat est « Répondu » ou « Intéressé ».', compute: (d, w) => inter(d, w).filter(r => REPLIED.includes(String(r.resultat))).length },
  { id: 'p_taux_reponse', domain: 'prospection', label: 'Taux de réponse', fmt: 'pct', goodWhenUp: true, info: 'Réponses reçues ÷ échanges. Mesure la qualité de vos accroches et de votre ciblage.', compute: (d, w) => { const x = inter(d, w); return ratio(x.filter(r => REPLIED.includes(String(r.resultat))).length, x.length); } },
  { id: 'p_interesses', domain: 'prospection', label: 'Prospects intéressés', fmt: 'int', goodWhenUp: true, info: 'Échanges dont le résultat est « Intéressé » : vos opportunités chaudes.', compute: (d, w) => inter(d, w).filter(r => r.resultat === 'Intéressé').length },
  { id: 'p_convertis', domain: 'prospection', label: 'Contacts convertis', fmt: 'int', goodWhenUp: true, info: 'Contacts passés au statut « Converti » sur la période.', compute: (d, w) => d.contacts.filter(r => r.statut === 'Converti' && inW(r.updated_at, w)).length },
  { id: 'p_taux_conv', domain: 'prospection', label: 'Taux de conversion', fmt: 'pct', goodWhenUp: true, info: 'Contacts convertis ÷ contacts contactés sur la période.', compute: (d, w) => ratio(d.contacts.filter(r => r.statut === 'Converti' && inW(r.updated_at, w)).length, new Set(inter(d, w).map(r => r.contact_id)).size) },
  { id: 'p_taches_done', domain: 'prospection', label: 'Tâches terminées', fmt: 'int', goodWhenUp: true, info: 'Tâches passées au statut « Terminé » sur la période.', compute: (d, w) => d.taches.filter(r => r.statut === 'Terminé' && inW(r.updated_at, w)).length },
  { id: 'p_taches_retard', domain: 'prospection', label: 'Tâches en retard', fmt: 'int', goodWhenUp: false, snapshot: true, info: 'Tâches en attente dont l\'échéance est dépassée, à l\'instant présent.', compute: d => d.taches.filter(r => r.statut === 'En attente' && t(r.date_echeance) < today()).length },
  { id: 'p_relances_faites', domain: 'prospection', label: 'Relances effectuées', fmt: 'int', goodWhenUp: true, info: 'Étapes de relance (J+2 à J+30) marquées « Fait ».', compute: (d, w) => d.relances.filter(r => r.statut === 'fait' && inW(r.updated_at, w)).length },
  { id: 'p_relances_attente', domain: 'prospection', label: 'Relances à faire', fmt: 'int', goodWhenUp: false, snapshot: true, info: 'Relances arrivées à échéance et pas encore traitées, à l\'instant présent.', compute: d => d.relances.filter(r => r.statut === 'en_attente' && t(`${r.date_relance}T23:59:59`) <= today()).length },
  { id: 'p_temps', domain: 'prospection', label: 'Temps de prospection', fmt: 'hours', goodWhenUp: true, info: 'Durée cumulée des sessions de travail enregistrées dans le pointage.', needs: ['sessions'], compute: (d, w) => sum(d.sessions.filter(r => inW(r.debut, w)), 'duree_minutes') / 60 },
  // ── Clients & revenus ──
  { id: 'c_actifs', domain: 'clients', adminOnly: true, label: 'Clients actifs', fmt: 'int', goodWhenUp: true, snapshot: true, info: 'Fiches clients au statut « Client ».', needs: ['clients'], compute: d => d.clients.filter(r => r.statut === 'client').length },
  { id: 'c_nouveaux', domain: 'clients', adminOnly: true, label: 'Nouveaux clients', fmt: 'int', goodWhenUp: true, info: 'Fiches clients créées sur la période.', needs: ['clients'], compute: (d, w) => d.clients.filter(r => inW(r.created_at, w)).length },
  { id: 'c_mrr', domain: 'clients', adminOnly: true, label: 'Revenu récurrent mensuel', fmt: 'eur', goodWhenUp: true, snapshot: true, info: 'Somme des abonnements actifs, hors taxes, par mois (MRR).', needs: ['abonnements'], compute: d => sum(d.abonnements.filter(r => r.statut === 'actif'), 'montant_ht') },
  { id: 'c_abos', domain: 'clients', adminOnly: true, label: 'Abonnements actifs', fmt: 'int', goodWhenUp: true, snapshot: true, info: 'Nombre d\'abonnements en cours.', needs: ['abonnements'], compute: d => d.abonnements.filter(r => r.statut === 'actif').length },
  { id: 'c_resilies', domain: 'clients', adminOnly: true, label: 'Abonnements résiliés', fmt: 'int', goodWhenUp: false, info: 'Abonnements passés au statut « Résilié » sur la période (désabonnements).', needs: ['abonnements'], compute: (d, w) => d.abonnements.filter(r => r.statut === 'resilie' && inW(r.updated_at, w)).length },
  { id: 'c_ca', domain: 'clients', adminOnly: true, label: 'Chiffre d\'affaires facturé (HT)', fmt: 'eur', goodWhenUp: true, info: 'Montant HT des factures émises sur la période, hors brouillons et factures annulées.', needs: ['factures'], compute: (d, w) => sum(fact(d, w), 'total_ht') },
  { id: 'c_encaisse', domain: 'clients', adminOnly: true, label: 'Encaissé (TTC)', fmt: 'eur', goodWhenUp: true, info: 'Montant des factures réglées sur la période.', needs: ['factures'], compute: (d, w) => sum(d.factures.filter(r => r.statut === 'payee' && inW(r.paid_at, w)), 'total_ttc') },
  { id: 'c_panier', domain: 'clients', adminOnly: true, label: 'Panier moyen (HT)', fmt: 'eur', goodWhenUp: true, info: 'Montant HT moyen d\'une facture émise sur la période.', needs: ['factures'], compute: (d, w) => { const f = fact(d, w); return f.length ? sum(f, 'total_ht') / f.length : null; } },
  { id: 'c_retard_n', domain: 'clients', adminOnly: true, label: 'Factures en retard', fmt: 'int', goodWhenUp: false, snapshot: true, info: 'Factures dont l\'échéance est dépassée et non payées.', needs: ['factures'], compute: d => d.factures.filter(r => ['envoyee', 'en_retard'].includes(String(r.statut)) && t(r.date_echeance) < today()).length },
  { id: 'c_retard_montant', domain: 'clients', adminOnly: true, label: 'Montant en retard (TTC)', fmt: 'eur', goodWhenUp: false, snapshot: true, info: 'Total TTC des factures en retard : l\'argent à relancer.', needs: ['factures'], compute: d => sum(d.factures.filter(r => ['envoyee', 'en_retard'].includes(String(r.statut)) && t(r.date_echeance) < today()), 'total_ttc') },
  { id: 'c_devis', domain: 'clients', adminOnly: true, label: 'Devis envoyés', fmt: 'int', goodWhenUp: true, info: 'Devis émis sur la période, hors brouillons.', needs: ['devis'], compute: (d, w) => d.devis.filter(r => inW(r.created_at, w) && r.statut !== 'brouillon').length },
  { id: 'c_devis_taux', domain: 'clients', adminOnly: true, label: 'Taux d\'acceptation des devis', fmt: 'pct', goodWhenUp: true, info: 'Devis acceptés ÷ devis émis sur la période.', needs: ['devis'], compute: (d, w) => { const x = d.devis.filter(r => inW(r.created_at, w) && r.statut !== 'brouillon'); return ratio(x.filter(r => r.statut === 'accepte').length, x.length); } },
  { id: 'c_contrats', domain: 'clients', adminOnly: true, label: 'Contrats signés', fmt: 'int', goodWhenUp: true, info: 'Contrats dont la date de signature tombe dans la période.', needs: ['contrats'], compute: (d, w) => d.contrats.filter(r => inW(r.date_signature, w)).length },
  // ── Croissance WebFitYou ──
  { id: 'g_inbound', domain: 'croissance', adminOnly: true, label: 'Prospects inbound', fmt: 'int', goodWhenUp: true, info: 'Contacts arrivés d\'eux-mêmes (site, recommandation, réseaux).', needs: ['contacts'], compute: (d, w) => d.contacts.filter(r => inW(r.created_at, w) && r.origine === 'inbound').length },
  { id: 'g_outbound', domain: 'croissance', adminOnly: true, label: 'Prospects outbound', fmt: 'int', goodWhenUp: true, info: 'Contacts que vous êtes allé chercher (prospection active).', needs: ['contacts'], compute: (d, w) => d.contacts.filter(r => inW(r.created_at, w) && r.origine !== 'inbound').length },
  { id: 'g_part_inbound', domain: 'croissance', adminOnly: true, label: 'Part d\'inbound', fmt: 'pct', goodWhenUp: true, info: 'Prospects inbound ÷ nouveaux prospects. Plus elle monte, moins vous dépendez de la prospection active.', needs: ['contacts'], compute: (d, w) => { const x = d.contacts.filter(r => inW(r.created_at, w)); return ratio(x.filter(r => r.origine === 'inbound').length, x.length); } },
  { id: 'g_pub_depenses', domain: 'croissance', adminOnly: true, label: 'Dépenses publicitaires', fmt: 'eur', goodWhenUp: false, info: 'Budget dépensé sur Google Ads, ChatGPT Ads et autres régies.', needs: ['adStats'], compute: (d, w) => sum(ad(d, w), 'cout') },
  { id: 'g_pub_clics', domain: 'croissance', adminOnly: true, label: 'Clics publicitaires', fmt: 'int', goodWhenUp: true, info: 'Clics obtenus par vos annonces.', needs: ['adStats'], compute: (d, w) => sum(ad(d, w), 'clics') },
  { id: 'g_pub_conv', domain: 'croissance', adminOnly: true, label: 'Conversions publicitaires', fmt: 'int', goodWhenUp: true, info: 'Actions utiles générées par les annonces (demandes, appels, rendez-vous).', needs: ['adStats'], compute: (d, w) => sum(ad(d, w), 'conversions') },
  { id: 'g_pub_cpa', domain: 'croissance', adminOnly: true, label: 'Coût par conversion', fmt: 'eur', goodWhenUp: false, info: 'Dépenses ÷ conversions : ce que vous coûte chaque prospect obtenu par la publicité.', needs: ['adStats'], compute: (d, w) => { const x = ad(d, w); const c = sum(x, 'conversions'); return c ? sum(x, 'cout') / c : null; } },
  { id: 'g_geo', domain: 'croissance', adminOnly: true, label: 'Taux de citation dans les IA', fmt: 'pct', goodWhenUp: true, info: 'Part des relevés GEO où WebFitYou est cité par ChatGPT, Perplexity, Gemini…', needs: ['geo'], compute: (d, w) => { const x = geo(d, w).filter(r => r.type === 'geo'); return ratio(x.filter(r => r.cite).length, x.length); } },
  { id: 'g_seo_pos', domain: 'croissance', adminOnly: true, label: 'Position SEO moyenne', fmt: 'dec', goodWhenUp: false, info: 'Rang moyen de vos mots-clés dans Google (1 = première place). Plus bas = mieux.', needs: ['geo'], compute: (d, w) => { const x = geo(d, w).filter(r => r.type === 'seo' && r.position != null); return x.length ? sum(x, 'position') / x.length : null; } },
  { id: 'g_seo_top10', domain: 'croissance', adminOnly: true, label: 'Mots-clés en première page', fmt: 'int', goodWhenUp: true, info: 'Relevés SEO où WebFitYou est classé dans les 10 premiers résultats.', needs: ['geo'], compute: (d, w) => geo(d, w).filter(r => r.type === 'seo' && r.position != null && Number(r.position) <= 10).length },
  { id: 'g_abonnes', domain: 'croissance', adminOnly: true, label: 'Abonnés sur les réseaux', fmt: 'int', goodWhenUp: true, snapshot: true, info: 'Dernier nombre d\'abonnés relevé sur chaque réseau de WebFitYou, additionnés.', needs: ['social'], compute: d => { const last = new Map<string, Row>(); for (const r of [...d.social].sort((a, b) => t(a.date) - t(b.date))) if (r.abonnes != null) last.set(String(r.reseau), r); return [...last.values()].reduce((s, r) => s + Number(r.abonnes), 0); } },
  { id: 'g_engagement', domain: 'croissance', adminOnly: true, label: 'Taux d\'engagement', fmt: 'pct', goodWhenUp: true, info: 'Engagements (likes, commentaires, partages) ÷ impressions sur vos réseaux.', needs: ['social'], compute: (d, w) => { const x = d.social.filter(r => inW(r.date, w)); return ratio(sum(x, 'engagements'), sum(x, 'impressions')); } },
  { id: 'g_publies', domain: 'croissance', adminOnly: true, label: 'Contenus publiés', fmt: 'int', goodWhenUp: true, info: 'Contenus du calendrier éditorial WebFitYou passés au statut « Publié ».', needs: ['editorial'], compute: (d, w) => d.editorial.filter(r => r.statut === 'publie' && inW(r.published_at, w)).length },
  { id: 'g_articles', domain: 'croissance', adminOnly: true, label: 'Articles de blog générés', fmt: 'int', goodWhenUp: true, info: 'Articles rédigés par l\'automatisation n8n sur la période.', needs: ['drafts'], compute: (d, w) => d.drafts.filter(r => inW(r.created_at, w) && r.statut !== 'erreur').length },
  // ── Équipe ──
  { id: 'e_actifs', domain: 'equipe', label: 'Membres actifs', fmt: 'int', goodWhenUp: true, info: 'Personnes ayant enregistré au moins un échange sur la période.', compute: (d, w) => new Set(inter(d, w).map(r => r.user_id)).size },
  { id: 'e_par_membre', domain: 'equipe', label: 'Échanges par membre actif', fmt: 'dec', goodWhenUp: true, info: 'Moyenne d\'échanges enregistrés par membre actif : le rythme de l\'équipe.', compute: (d, w) => { const x = inter(d, w); const n = new Set(x.map(r => r.user_id)).size; return n ? x.length / n : null; } },
];

export const PRESETS: { id: string; label: string; ids: string[] }[] = [
  { id: 'essentiel', label: 'Essentiel', ids: ['p_echanges', 'p_taux_reponse', 'p_convertis', 'c_mrr', 'c_ca', 'c_retard_montant'] },
  { id: 'prospection', label: 'Prospection complète', ids: KPIS.filter(k => k.domain === 'prospection').map(k => k.id) },
  { id: 'direction', label: 'Direction', ids: ['c_mrr', 'c_ca', 'c_encaisse', 'c_retard_montant', 'c_devis_taux', 'g_part_inbound', 'g_pub_cpa', 'g_geo', 'p_taux_conv', 'c_actifs'] },
];

export function fmtValue(v: number | null, f: Fmt): string {
  if (v == null || Number.isNaN(v)) return '–';
  const n = (x: number, d = 0) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: d }).format(x);
  if (f === 'pct') return `${n(v, 1)} %`;
  if (f === 'eur') return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(v / 100);
  if (f === 'hours') return `${n(v, 1)} h`;
  if (f === 'dec') return n(v, 1);
  return n(v);
}

export async function fetchKpiData(fromTs: number): Promise<Data> {
  const since = new Date(fromTs).toISOString();
  const missing = new Set<string>();
  const get = async (key: keyof Data, table: string, select: string, filter?: (q: any) => any, fallback?: string) => { // eslint-disable-line @typescript-eslint/no-explicit-any
    let q: any = supabase.from(table).select(select).limit(5000); // eslint-disable-line @typescript-eslint/no-explicit-any
    if (filter) q = filter(q);
    let { data, error } = await q;
    if (error && fallback) { q = supabase.from(table).select(fallback).limit(5000); if (filter) q = filter(q); ({ data, error } = await q); }
    if (error) { missing.add(String(key)); return []; }
    return (data ?? []) as Record<string, unknown>[];
  };
  const [contacts, interactions, taches, relances, sessions, clients, abonnements, factures, devis, contrats, adStats, geo, social, editorial, drafts] = await Promise.all([
    get('contacts', 'contacts', 'created_at, updated_at, statut, origine', undefined, 'created_at, updated_at, statut'),
    get('interactions', 'interactions', 'contact_id, user_id, type, resultat, date_heure', q => q.gte('date_heure', since)),
    get('taches', 'taches', 'statut, updated_at, date_echeance'),
    get('relances', 'relances', 'statut, date_relance, updated_at'),
    get('sessions', 'sessions_travail', 'debut, duree_minutes', q => q.gte('debut', since)),
    get('clients', 'clients', 'statut, created_at'),
    get('abonnements', 'abonnements', 'statut, montant_ht, updated_at'),
    get('factures', 'factures', 'statut, total_ht, total_ttc, date_emission, created_at, paid_at, date_echeance'),
    get('devis', 'devis', 'statut, created_at'),
    get('contrats', 'contrats', 'statut, date_signature'),
    get('adStats', 'ad_stats', 'date, cout, clics, conversions', q => q.gte('date', since.slice(0, 10))),
    get('geo', 'own_visibility_checks', 'date, type, position, cite', q => q.gte('date', since.slice(0, 10))),
    get('social', 'social_metrics', 'date, reseau, abonnes, impressions, engagements', q => q.is('client_id', null)),
    get('editorial', 'editorial_calendar_items', 'statut, published_at', q => q.is('client_id', null)),
    get('drafts', 'blog_drafts', 'created_at, statut', q => q.gte('created_at', since)),
  ]);
  return { contacts, interactions, taches, relances, sessions, clients, abonnements, factures, devis, contrats, adStats, geo, social, editorial, drafts, missing };
}

