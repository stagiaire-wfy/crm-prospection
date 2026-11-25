// @ts-nocheck -- code importé de Crm-wfy, typage à nettoyer progressivement
import { supabase } from '../lib/supabase';
import { formatPrenom, formatNom } from '../utils/format';

export type SectionId = 'seo' | 'social' | 'contenus' | 'sites' | 'travaux' | 'prestations';
export const SECTIONS: { id: SectionId; label: string; info: string; default: boolean }[] = [
  { id: 'seo', label: 'Référencement (SEO)', info: 'Trafic, clics, impressions, position dans Google et pages indexées, avec l\'évolution sur la période.', default: true },
  { id: 'social', label: 'Réseaux sociaux', info: 'Publications, visuels et articles livrés, et audience si elle est suivie.', default: true },
  { id: 'contenus', label: 'Contenus publiés et à venir', info: 'Ce qui a été publié sur la période et ce qui est planifié ensuite.', default: true },
  { id: 'sites', label: 'Site web', info: 'État du site, visiteurs, demandes reçues et vitesse (PageSpeed).', default: true },
  { id: 'travaux', label: 'Travaux réalisés', info: 'Les tâches terminées pour ce client sur la période (titres uniquement).', default: false },
  { id: 'prestations', label: 'Vos prestations', info: 'Les abonnements en cours (nom de la prestation uniquement, sans montant).', default: false },
];

export type Range = { from: string; to: string };
const DAY = 864e5;
export const isoDay = (d: Date) => d.toISOString().slice(0, 10);
export const presetRange = (days: number): Range => ({ from: isoDay(new Date(Date.now() - days * DAY)), to: isoDay(new Date()) });

// Nettoie le texte pour la police standard du PDF (Latin-1 + quelques signes) : l'hébreu et les emojis ne sont pas affichables.
export const safe = (v: unknown) => String(v ?? '').replace(/[  ]/g, ' ').replace(/[^ -ÿ–—‘’“”€…]/g, '').trim();
export const num = (v: number | null | undefined, dec = 0) => (v == null ? '–' : new Intl.NumberFormat('fr-FR', { maximumFractionDigits: dec }).format(v).replace(/[  ]/g, ' '));
export const dateFr = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
export const dateShort = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });

export type Metric = { key: string; label: string; first: number | null; last: number | null; diff: number | null; pct: number | null; goodWhenUp: boolean; dec?: boolean };
export type ReportData = {
  client: { nom: string; entreprise: string | null; url: string | null };
  range: Range; generatedAt: string; sections: SectionId[]; commentaire: string; titre: string;
  highlights: string[];
  seo: { rows: any[]; metrics: Metric[] } | null;
  social: { byReseau: { reseau: string; posts: number; visuels: number; articles: number; abonnes: number | null; impressions: number | null; engagements: number | null }[]; perMonth: { label: string; posts: number }[]; totals: { posts: number; visuels: number; articles: number } } | null;
  contenus: { publies: any[]; avenir: any[]; parReseau: { reseau: string; n: number }[] } | null;
  sites: { nom: string; url: string; statut: string; visiteurs: number | null; leads: number | null; mobile: number | null; desktop: number | null; date: string | null }[] | null;
  travaux: { titre: string; date: string }[] | null;
  prestations: { nom: string; debut: string | null }[] | null;
};

const RESEAUX: Record<string, string> = { instagram: 'Instagram', facebook: 'Facebook', linkedin: 'LinkedIn', tiktok: 'TikTok', youtube: 'YouTube', x: 'X', pinterest: 'Pinterest', blog: 'Blog', newsletter: 'Newsletter', autre: 'Autre' };
export const reseauLabel = (r: string) => RESEAUX[r] ?? r;
export const STATUT_SITE: Record<string, string> = { en_creation: 'En création', en_ligne: 'En ligne', maintenance: 'Maintenance', hors_ligne: 'Hors ligne' };

const METRICS = [
  { key: 'trafic_organique', label: 'Trafic organique', goodWhenUp: true }, { key: 'clics', label: 'Clics', goodWhenUp: true }, { key: 'impressions', label: 'Impressions', goodWhenUp: true },
  { key: 'position_moyenne', label: 'Position moyenne', goodWhenUp: false, dec: true }, { key: 'pages_indexees', label: 'Pages indexées', goodWhenUp: true }, { key: 'backlinks', label: 'Backlinks', goodWhenUp: true },
];

export async function collectReportData(clientId: string, range: Range, sections: SectionId[], commentaire: string, titre: string): Promise<ReportData> {
  const want = (s: SectionId) => sections.includes(s);
  const { data: c } = await supabase.from('clients').select('prenom, nom, entreprise, url_site').eq('id', clientId).single();
  const [seoQ, socQ, edQ, sitesQ, todoQ, aboQ] = await Promise.all([
    want('seo') ? supabase.from('seo_metrics').select('*').eq('client_id', clientId).gte('date', range.from).lte('date', range.to).order('date') : null,
    want('social') ? supabase.from('social_metrics').select('*').eq('client_id', clientId).gte('date', range.from).lte('date', range.to).order('date') : null,
    want('contenus') ? supabase.from('editorial_calendar_items').select('*').eq('client_id', clientId).order('date_publication_prevue') : null,
    want('sites') ? supabase.from('client_sites').select('*, client_site_stats(*)').eq('client_id', clientId) : null,
    want('travaux') ? supabase.from('client_todos').select('titre, statut, completed_at, updated_at').eq('client_id', clientId).eq('statut', 'termine') : null,
    want('prestations') ? supabase.from('abonnements').select('date_debut, statut, produits(nom)').eq('client_id', clientId).eq('statut', 'actif') : null,
  ]);

  const out: ReportData = {
    client: { nom: safe(`${formatPrenom(c?.prenom)} ${formatNom(c?.nom)}`), entreprise: c?.entreprise ? safe(c.entreprise) || null : null, url: c?.url_site ?? null },
    range, generatedAt: new Date().toISOString(), sections, commentaire: safe(commentaire), titre: safe(titre) || 'Rapport d\'activité',
    highlights: [], seo: null, social: null, contenus: null, sites: null, travaux: null, prestations: null,
  };

  if (seoQ) {
    const rows = seoQ.data ?? [];
    const first = rows[0], last = rows[rows.length - 1];
    out.seo = { rows, metrics: METRICS.map(m => {
      const f = first?.[m.key] ?? null, l = last?.[m.key] ?? null;
      const diff = f != null && l != null && rows.length > 1 ? l - f : null;
      return { ...m, first: f, last: l, diff, pct: diff != null && f ? (diff / Math.abs(f)) * 100 : null };
    }).filter(m => m.first != null || m.last != null) };
    for (const m of out.seo.metrics) {
      if (m.diff == null || m.diff === 0) continue;
      const better = (m.diff > 0) === m.goodWhenUp;
      if (['trafic_organique', 'clics', 'position_moyenne'].includes(m.key)) out.highlights.push(m.key === 'position_moyenne' ? `Position moyenne dans Google : ${num(m.first, 1)} → ${num(m.last, 1)} (${better ? 'amélioration' : 'à surveiller'}).`.replace('→', 'vers') : `${m.label} : ${num(m.first)} à ${num(m.last)}, soit ${m.pct != null ? (m.pct > 0 ? '+' : '') + num(m.pct) + ' %' : ''} sur la période.`);
    }
  }
  if (socQ) {
    const rows = socQ.data ?? [];
    const by = new Map<string, any>();
    for (const r of rows) {
      const e = by.get(r.reseau) ?? { reseau: r.reseau, posts: 0, visuels: 0, articles: 0, abonnes: null, impressions: 0, engagements: 0, _hasI: false };
      e.posts += r.nombre_posts ?? 0; e.visuels += r.nombre_visuels_fournis ?? 0; e.articles += r.nombre_articles_blog_publies ?? 0;
      if (r.abonnes != null) e.abonnes = r.abonnes; if (r.impressions != null) { e.impressions += r.impressions; e._hasI = true; } if (r.engagements != null) e.engagements += r.engagements;
      by.set(r.reseau, e);
    }
    const byReseau = [...by.values()].map(e => ({ ...e, impressions: e._hasI ? e.impressions : null, engagements: e._hasI ? e.engagements : null })).sort((a, b) => b.posts - a.posts);
    const months = new Map<string, number>();
    for (const r of rows) { const k = r.date.slice(0, 7); months.set(k, (months.get(k) ?? 0) + (r.nombre_posts ?? 0)); }
    out.social = { byReseau, perMonth: [...months.entries()].map(([k, posts]) => ({ label: new Date(`${k}-15T12:00:00`).toLocaleDateString('fr-FR', { month: 'short' }), posts })), totals: { posts: byReseau.reduce((s, e) => s + e.posts, 0), visuels: byReseau.reduce((s, e) => s + e.visuels, 0), articles: byReseau.reduce((s, e) => s + e.articles, 0) } };
    if (out.social.totals.posts) out.highlights.push(`${out.social.totals.posts} publication${out.social.totals.posts > 1 ? 's' : ''} sur les réseaux sociaux${out.social.totals.articles ? `, ${out.social.totals.articles} article${out.social.totals.articles > 1 ? 's' : ''} de blog` : ''}.`);
  }
  if (edQ) {
    const items = edQ.data ?? [], today = isoDay(new Date());
    const publies = items.filter(i => i.statut === 'publie' && i.date_publication_prevue >= range.from && i.date_publication_prevue <= range.to);
    const avenir = items.filter(i => i.statut !== 'publie' && i.date_publication_prevue >= today).slice(0, 12);
    const m = new Map<string, number>(); publies.forEach(i => m.set(i.reseau, (m.get(i.reseau) ?? 0) + 1));
    out.contenus = { publies, avenir, parReseau: [...m.entries()].map(([reseau, n]) => ({ reseau, n })).sort((a, b) => b.n - a.n) };
    if (publies.length) out.highlights.push(`${publies.length} contenu${publies.length > 1 ? 's' : ''} publié${publies.length > 1 ? 's' : ''} ; ${avenir.length} déjà planifié${avenir.length > 1 ? 's' : ''} pour la suite.`);
  }
  if (sitesQ) {
    out.sites = (sitesQ.data ?? []).map(s => {
      const stats = (s.client_site_stats ?? []).filter(x => x.date <= range.to).sort((a, b) => b.date.localeCompare(a.date));
      const st = stats[0];
      return { nom: safe(s.nom), url: s.url, statut: s.statut, visiteurs: st?.visiteurs ?? null, leads: st?.leads ?? null, mobile: st?.score_mobile ?? null, desktop: st?.score_desktop ?? null, date: st?.date ?? null };
    });
  }
  if (todoQ) out.travaux = (todoQ.data ?? []).map(t => ({ titre: safe(t.titre), date: (t.completed_at ?? t.updated_at ?? '').slice(0, 10) })).filter(t => t.date >= range.from && t.date <= range.to).sort((a, b) => b.date.localeCompare(a.date));
  if (aboQ) out.prestations = (aboQ.data ?? []).map(a => ({ nom: safe(a.produits?.nom ?? 'Prestation'), debut: a.date_debut }));
  return out;
}
