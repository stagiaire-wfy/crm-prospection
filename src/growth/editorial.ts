// Constantes partagées par le calendrier éditorial et les réseaux sociaux.
export const RESEAUX: Record<string, { label: string; chip: string }> = {
  instagram: { label: 'Instagram', chip: 'bg-pink-50 text-pink-700' },
  facebook: { label: 'Facebook', chip: 'bg-blue-50 text-blue-700' },
  linkedin: { label: 'LinkedIn', chip: 'bg-cyan-50 text-cyan-700' },
  tiktok: { label: 'TikTok', chip: 'bg-slate-100 text-slate-800' },
  youtube: { label: 'YouTube', chip: 'bg-red-50 text-red-700' },
  x: { label: 'X', chip: 'bg-slate-100 text-slate-700' },
  pinterest: { label: 'Pinterest', chip: 'bg-rose-50 text-rose-700' },
  blog: { label: 'Blog / site', chip: 'bg-emerald-50 text-emerald-700' },
  newsletter: { label: 'Newsletter', chip: 'bg-amber-50 text-amber-700' },
  autre: { label: 'Autre', chip: 'bg-slate-100 text-slate-600' },
};
export const FORMATS: Record<string, string> = { article_blog: 'Article de blog', post_reseau: 'Post', reel: 'Reel / court', carrousel: 'Carrousel', story: 'Story', video: 'Vidéo', newsletter: 'Newsletter', autre: 'Autre' };
export const STATUTS: Record<string, { label: string; chip: string; next?: string }> = {
  idee: { label: 'Idée', chip: 'bg-slate-100 text-slate-600', next: 'en_redaction' },
  en_redaction: { label: 'En rédaction', chip: 'bg-amber-50 text-amber-700', next: 'a_valider' },
  a_valider: { label: 'À valider', chip: 'bg-violet-50 text-violet-700', next: 'planifie' },
  planifie: { label: 'Planifié', chip: 'bg-blue-50 text-blue-700', next: 'publie' },
  publie: { label: 'Publié', chip: 'bg-emerald-50 text-emerald-700' },
};
export const OBJECTIFS = ['Notoriété', 'Trafic', 'Génération de leads', 'Conversion', 'Fidélisation', 'Autorité / expertise'];
