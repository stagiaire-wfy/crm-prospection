import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Check, Copy, Download, ExternalLink, FileJson, FileText, Loader2, Plus, Sparkles, Table2, Trash2, Upload, Workflow } from 'lucide-react';
import { supabase } from '../lib/supabase';
import PageHeader from '../ui/PageHeader';
import InfoTip from '../ui/InfoTip';
import { Panel, Empty, btn, btnGhost, Field, TextInput, Select, Pill, field } from './kit';

type Article = { title: string; slug: string; excerpt: string; meta_description: string; category: string; tags: string[]; intro: string; sections: { heading: string; body: string[] }[]; conclusion: string; faq: { question: string; answer: string }[]; word_count: number; reading_time: string };
type Draft = { id: string; topic_id?: string | null; sujet: string; mots_cles: string | null; categorie: string | null; statut: 'en_cours' | 'a_relire' | 'valide' | 'publie' | 'erreur'; longueur: string; article: Article | null; erreur: string | null; created_at: string };
type Wf = { id: string; code: string; nom: string; description: string | null; categorie: string; declenchement: string; n8n_workflow_id: string | null; actif: boolean; workflow_json: Record<string, unknown> | null };
type Topic = { id: string; ordre: number; titre: string; theme: string | null; mots_cles: string | null; etat: 'a_rediger' | 'en_cours' | 'fait'; notes: string | null };

// Analyse d'un export n8n : nom, déclencheur, secrets en clair.
function inspectWorkflow(json: any, fileName: string) { // eslint-disable-line @typescript-eslint/no-explicit-any
  if (!json || !Array.isArray(json.nodes) || typeof json.connections !== 'object') throw new Error('Ce fichier n\'est pas un export de workflow n8n (nodes / connections introuvables).');
  const trig = json.nodes.find((n: any) => /trigger|webhook/i.test(String(n.type))); // eslint-disable-line @typescript-eslint/no-explicit-any
  const declenchement = !trig ? 'manuel' : /schedule|cron/i.test(trig.type) ? 'planifie' : /webhook/i.test(trig.type) ? 'webhook' : 'manuel';
  const secrets: string[] = [];
  const walk = (v: unknown, node: string, key = '') => { if (typeof v === 'string') { if (/secret|api[-_ ]?key|token|password|authorization/i.test(key) && v.length > 12 && !v.startsWith('=')) secrets.push(`${node} (${key})`); } else if (v && typeof v === 'object') { const o = v as Record<string, unknown>; if (typeof o.name === 'string' && typeof o.value === 'string' && /secret|api[-_ ]?key|token|authorization/i.test(o.name) && o.value.length > 12 && !o.value.startsWith('=')) secrets.push(`${node} (${o.name})`); for (const [k, x] of Object.entries(o)) walk(x, node, k); } };
  for (const n of json.nodes) walk(n.parameters, String(n.name));
  return { nom: String(json.name || fileName.replace(/\.json$/i, '')), declenchement, nodes: json.nodes.length, secrets: [...new Set(secrets)] };
}
const parseSheet = (text: string) => {
  const lines = text.replace(/\r/g, '').split('\n').filter(l => l.trim());
  if (!lines.length) return [];
  const sep = lines[0].includes('\t') ? '\t' : lines[0].includes(';') ? ';' : ',';
  const cells = lines.map(l => l.split(sep).map(c => c.trim().replace(/^"|"$/g, '')));
  const norm = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const head = cells[0].map(norm);
  const hasHeader = head.some(h => /titre|sujet/.test(h));
  const idx = (re: RegExp, fallback: number) => { const i = head.findIndex(h => re.test(h)); return hasHeader ? i : fallback; };
  const iT = idx(/titre|sujet/, 0), iTh = idx(/theme/, 1), iK = idx(/mot/, 2), iE = idx(/etat|statut/, 3);
  return cells.slice(hasHeader ? 1 : 0).map(r => ({ titre: r[iT] ?? '', theme: iTh >= 0 ? r[iTh] ?? '' : '', mots_cles: iK >= 0 ? r[iK] ?? '' : '', etat: iE >= 0 && /fait|publi|redige|termin|ok/.test(norm(r[iE] ?? '')) ? 'fait' : 'a_rediger' })).filter(r => r.titre);
};

const STATUT: Record<Draft['statut'], { label: string; tone: 'gray' | 'amber' | 'green' | 'red' }> = { en_cours: { label: 'Rédaction…', tone: 'gray' }, a_relire: { label: 'À relire', tone: 'amber' }, valide: { label: 'Validé', tone: 'green' }, publie: { label: 'Publié', tone: 'green' }, erreur: { label: 'Erreur', tone: 'red' } };
const CATEGORIES = ['SEO', 'GEO', 'Creation de site', 'Strategie digitale', 'Reseaux sociaux', 'Publicite'];
const N8N_BASE = 'https://alyah-knowledge.app.n8n.cloud/workflow/';
const TRIGGER = { manuel: 'Manuel', planifie: 'Planifié', webhook: 'Déclenché par le CRM' } as const;

const toMarkdown = (a: Article) => [`# ${a.title}`, '', a.intro, ...a.sections.flatMap(s => ['', `## ${s.heading}`, '', ...s.body.flatMap(p => [p, ''])]), '## Conclusion', '', a.conclusion, '', '## Questions fréquentes', '', ...a.faq.flatMap(f => [`**${f.question}**`, '', f.answer, ''])].join('\n');

export default function Automatisation() {
  const [tab, setTab] = useState<'blog' | 'sujets' | 'workflows'>('blog');
  const [topics, setTopics] = useState<Topic[]>([]);
  const [paste, setPaste] = useState('');
  const [showPaste, setShowPaste] = useState(false);
  const [upload, setUpload] = useState<{ nom: string; declenchement: string; nodes: number; secrets: string[]; json: Record<string, unknown> } | null>(null);
  const [dropError, setDropError] = useState('');
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [wfs, setWfs] = useState<Wf[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [f, setF] = useState({ sujet: '', mots_cles: '', categorie: '', ton: '', longueur: 'standard' });

  const load = useCallback(async () => {
    const [a, b, c] = await Promise.all([supabase.from('blog_drafts').select('*').order('created_at', { ascending: false }).limit(100), supabase.from('automation_workflows').select('*').order('nom'), supabase.from('blog_topics').select('*').order('ordre').order('created_at')]);
    if (a.error || b.error || c.error) { setError((a.error ?? b.error ?? c.error)!.message); return; }
    setError(''); setDrafts((a.data ?? []) as Draft[]); setWfs((b.data ?? []) as Wf[]); setTopics((c.data ?? []) as Topic[]);
  }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (!drafts.some(d => d.statut === 'en_cours')) return; const t = setInterval(() => void load(), 5000); return () => clearInterval(t); }, [drafts, load]);

  const run = async (id: string) => {
    const { error: e } = await supabase.functions.invoke('blog-generate', { body: { draft_id: id } });
    if (e) { /* le statut d'erreur est enregistré côté serveur */ }
    void load();
  };
  const generate = async (src?: { sujet: string; mots_cles?: string | null; categorie?: string | null; topicId?: string }) => {
    const sujet = (src?.sujet ?? f.sujet).trim();
    if (!sujet) return;
    setBusy(true); setError('');
    const { data, error: e } = await supabase.from('blog_drafts').insert({ sujet, mots_cles: (src ? src.mots_cles : f.mots_cles) || null, categorie: (src ? src.categorie : f.categorie) || null, ton: f.ton || null, longueur: f.longueur, topic_id: src?.topicId ?? null }).select('id').single();
    setBusy(false);
    if (e || !data) { setError(e?.message ?? 'Création impossible.'); return; }
    if (src?.topicId) await supabase.from('blog_topics').update({ etat: 'en_cours' }).eq('id', src.topicId); else setF({ ...f, sujet: '', mots_cles: '' });
    void load(); void run(data.id);
  };
  const genTopic = (t: Topic) => generate({ sujet: t.titre, mots_cles: t.mots_cles, categorie: CATEGORIES.find(c => c.toLowerCase() === (t.theme ?? '').toLowerCase()) ?? null, topicId: t.id });
  const next = topics.find(t => t.etat === 'a_rediger');
  const saveTopic = async (id: string, patch: Partial<Topic>) => { setTopics(ts => ts.map(t => (t.id === id ? { ...t, ...patch } : t))); await supabase.from('blog_topics').update(patch).eq('id', id); };
  const addTopic = async () => { await supabase.from('blog_topics').insert({ titre: 'Nouveau sujet', ordre: (topics[topics.length - 1]?.ordre ?? 0) + 1 }); void load(); };
  const delTopic = async (id: string) => { await supabase.from('blog_topics').delete().eq('id', id); void load(); };
  const importPaste = async () => { const rows = parseSheet(paste); if (!rows.length) return; const base = topics[topics.length - 1]?.ordre ?? 0; const { error: e } = await supabase.from('blog_topics').insert(rows.map((r, i) => ({ ...r, ordre: base + i + 1 }))); if (e) { setError(e.message); return; } setPaste(''); setShowPaste(false); void load(); };
  const onSheetFile = async (file: File) => setPaste(await file.text());
  const onJsonFile = async (file: File) => { setDropError(''); try { const json = JSON.parse(await file.text()); const info = inspectWorkflow(json, file.name); setUpload({ ...info, json }); } catch (e) { setUpload(null); setDropError((e as Error).message.includes('JSON') ? 'Fichier JSON invalide.' : (e as Error).message); } };
  const saveUpload = async () => { if (!upload) return; const { error: e } = await supabase.from('automation_workflows').insert({ code: `import-${Date.now()}`, nom: upload.nom, description: `Importé depuis un fichier · ${upload.nodes} nœuds`, categorie: 'autre', declenchement: upload.declenchement, workflow_json: upload.json, actif: false }); if (e) { setError(e.message); return; } setUpload(null); void load(); };
  const downloadWf = (w: Wf) => { const url = URL.createObjectURL(new Blob([JSON.stringify(w.workflow_json, null, 2)], { type: 'application/json' })); const a = document.createElement('a'); a.href = url; a.download = `${w.nom.replace(/[^\w-]+/g, '-')}.json`; a.click(); URL.revokeObjectURL(url); };
  const delWf = async (id: string) => { if (!confirm('Retirer ce workflow du CRM ? Il n\'est pas supprimé dans n8n.')) return; await supabase.from('automation_workflows').delete().eq('id', id); void load(); };
  useEffect(() => { // un sujet dont l'article est rédigé passe automatiquement à « Fait »
    const done = drafts.filter(d => d.topic_id && ['a_relire', 'valide', 'publie'].includes(d.statut)).map(d => d.topic_id as string);
    const stale = topics.filter(t => t.etat === 'en_cours' && done.includes(t.id));
    if (stale.length) void Promise.all(stale.map(t => supabase.from('blog_topics').update({ etat: 'fait' }).eq('id', t.id))).then(() => load());
  }, [drafts, topics, load]);
  const setStatut = async (id: string, statut: Draft['statut']) => { await supabase.from('blog_drafts').update({ statut, updated_at: new Date().toISOString() }).eq('id', id); void load(); };
  const remove = async (id: string) => { if (!confirm('Supprimer ce brouillon ?')) return; await supabase.from('blog_drafts').delete().eq('id', id); setOpenId(null); void load(); };
  const open = drafts.find(d => d.id === openId) ?? null;

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title={<span className="inline-flex items-center gap-2">Automatisation<InfoTip text="Vos automatisations tournent dans n8n. Ici vous les déclenchez depuis le CRM, vous relisez ce qu'elles produisent et vous suivez leur état. Aucun article n'est publié sans votre validation." /></span>}
        subtitle="Génération d'articles de blog et workflows n8n."
      />
      {error && <p className="mb-4 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}
      <div className="mb-5 inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-sm">
        {([['blog', 'Génération de blog', FileText], ['sujets', 'Sujets à rédiger', Table2], ['workflows', 'Workflows n8n', Workflow]] as const).map(([id, label, Icon]) => <button key={id} onClick={() => setTab(id)} className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 font-medium ${tab === id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900'}`}><Icon className="h-3.5 w-3.5" />{label}</button>)}
      </div>

      {tab === 'blog' && (
        <div className="grid gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
          <Panel title="Nouvel article">
            <div className="space-y-3 p-5">
              <Field label="Sujet"><TextInput value={f.sujet} onChange={e => setF({ ...f, sujet: e.target.value })} placeholder="Pourquoi un site vitrine ne suffit plus en 2026" /></Field>
              <Field label="Mots-clés SEO"><TextInput value={f.mots_cles} onChange={e => setF({ ...f, mots_cles: e.target.value })} placeholder="création site web, SEO local" /></Field>
              <Field label="Catégorie"><Select value={f.categorie} onChange={e => setF({ ...f, categorie: e.target.value })}><option value="">Choisie par l'IA</option>{CATEGORIES.map(c => <option key={c}>{c}</option>)}</Select></Field>
              <Field label="Longueur"><Select value={f.longueur} onChange={e => setF({ ...f, longueur: e.target.value })}><option value="standard">Standard (5 sections)</option><option value="long">Long format (7 sections)</option></Select></Field>
              <button className={`${btn} w-full justify-center`} onClick={() => void generate()} disabled={busy || !f.sujet.trim()}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}Générer l'article</button>
              <p className="text-xs text-slate-400">La rédaction prend 1 à 2 minutes. L'article arrive en « À relire » : rien n'est publié automatiquement.</p>
            </div>
          </Panel>

          <Panel title="Brouillons">
            {drafts.length === 0 ? <Empty>Aucun brouillon pour l'instant.</Empty> : (
              <ul className="divide-y divide-slate-100">
                {drafts.map(d => (
                  <li key={d.id}><button onClick={() => setOpenId(d.id)} className={`flex w-full items-center gap-3 px-5 py-3 text-left hover:bg-slate-50 ${openId === d.id ? 'bg-slate-50' : ''}`}>
                    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-slate-900">{d.article?.title || d.sujet}</span><span className="block truncate text-xs text-slate-400">{new Date(d.created_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}{d.article ? ` · ${d.article.word_count} mots` : ''}{d.erreur ? ` · ${d.erreur}` : ''}</span></span>
                    {d.statut === 'en_cours' && <Loader2 className="h-4 w-4 animate-spin text-slate-400" />}<Pill tone={STATUT[d.statut].tone}>{STATUT[d.statut].label}</Pill>
                  </button></li>
                ))}
              </ul>
            )}
          </Panel>

          {open && (
            <div className="lg:col-span-2">
              <Panel title="Relecture" action={<div className="flex items-center gap-2">
                {open.statut === 'erreur' && <button className={btnGhost} onClick={() => { void setStatut(open.id, 'en_cours'); void run(open.id); }}>Relancer</button>}
                {open.article && <button className={btnGhost} onClick={() => { void navigator.clipboard.writeText(toMarkdown(open.article!)); setCopied(true); setTimeout(() => setCopied(false), 1800); }}>{copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}Copier en Markdown</button>}
                {open.statut === 'a_relire' && <button className={btn} onClick={() => void setStatut(open.id, 'valide')}><Check className="h-4 w-4" />Valider</button>}
                {open.statut === 'valide' && <button className={btn} onClick={() => void setStatut(open.id, 'publie')}>Marquer comme publié</button>}
                <button aria-label="Supprimer" className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600" onClick={() => void remove(open.id)}><Trash2 className="h-4 w-4" /></button>
              </div>}>
                {!open.article ? <p className="px-5 py-10 text-center text-sm text-slate-400">{open.statut === 'en_cours' ? 'Rédaction en cours…' : open.erreur || 'Aucun contenu.'}</p> : (
                  <article className="max-h-[640px] space-y-5 overflow-y-auto p-6">
                    <header><h2 className="text-xl font-semibold tracking-tight text-slate-900">{open.article.title}</h2><p className="mt-1 text-sm text-slate-500">{open.article.excerpt}</p>
                      <p className="mt-2 text-xs text-slate-400">/{open.article.slug} · {open.article.category} · {open.article.reading_time} · {open.article.tags.join(', ')}</p><p className="mt-1 text-xs text-slate-400">Meta : {open.article.meta_description}</p></header>
                    <div className="space-y-3 text-sm leading-relaxed text-slate-700">{open.article.intro.split('\n').filter(Boolean).map((p, i) => <p key={i}>{p}</p>)}</div>
                    {open.article.sections.map(s => <section key={s.heading}><h3 className="mb-2 text-base font-semibold text-slate-900">{s.heading}</h3><div className="space-y-3 text-sm leading-relaxed text-slate-700">{s.body.map((p, i) => <p key={i}>{p}</p>)}</div></section>)}
                    <section><h3 className="mb-2 text-base font-semibold text-slate-900">Conclusion</h3><p className="text-sm leading-relaxed text-slate-700">{open.article.conclusion}</p></section>
                    {open.article.faq.length > 0 && <section><h3 className="mb-2 text-base font-semibold text-slate-900">Questions fréquentes</h3><dl className="space-y-3">{open.article.faq.map(q => <div key={q.question}><dt className="text-sm font-medium text-slate-900">{q.question}</dt><dd className="mt-0.5 text-sm text-slate-600">{q.answer}</dd></div>)}</dl></section>}
                  </article>
                )}
              </Panel>
            </div>
          )}
        </div>
      )}

      {tab === 'sujets' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-500">{topics.filter(t => t.etat === 'a_rediger').length} sujet(s) à rédiger sur {topics.length}. Cliquez dans une cellule pour la modifier.</p>
            <div className="flex flex-wrap gap-2">
              <button className={btnGhost} onClick={() => setShowPaste(o => !o)}><Upload className="h-4 w-4" />Importer un tableur</button>
              <button className={btnGhost} onClick={() => void addTopic()}><Plus className="h-4 w-4" />Ajouter une ligne</button>
              <button className={btn} disabled={!next || busy} onClick={() => next && void genTopic(next)}><Sparkles className="h-4 w-4" />Rédiger le prochain sujet</button>
            </div>
          </div>
          {showPaste && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-sm text-slate-600">Collez les lignes de votre tableur (Google Sheets, Excel) ou chargez un fichier CSV. Colonnes reconnues : <strong>Titre sujet</strong>, <strong>Thème</strong>, <strong>Mots-clés SEO</strong>, <strong>État</strong>. Les lignes déjà « Fait » restent cochées comme faites.</p>
              <textarea value={paste} onChange={e => setPaste(e.target.value)} rows={6} placeholder={'Titre sujet\tThème\tMots-clés SEO\tÉtat\nPourquoi un site vitrine ne suffit plus\tSEO\tcréation site web\t'} className={`${field} font-mono text-xs`} />
              <div className="flex items-center gap-2"><label className={`${btnGhost} cursor-pointer`}>Choisir un fichier CSV<input type="file" accept=".csv,.tsv,.txt" className="hidden" onChange={e => e.target.files?.[0] && void onSheetFile(e.target.files[0])} /></label>
                <button className={btn} disabled={!parseSheet(paste).length} onClick={() => void importPaste()}>Importer {parseSheet(paste).length || ''} ligne(s)</button><button className={btnGhost} onClick={() => setShowPaste(false)}>Annuler</button></div>
            </div>
          )}
          <Panel>
            {topics.length === 0 ? <Empty>Aucun sujet. Importez votre tableur ou ajoutez une première ligne.</Empty> : (
              <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm">
                <thead className="bg-slate-50"><tr>{['#', 'Titre du sujet', 'Thème', 'Mots-clés SEO', 'État', ''].map(h => <th key={h} className="px-4 py-2.5 text-xs font-medium text-slate-500">{h}</th>)}</tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {topics.map((t, i) => (
                    <tr key={t.id} className={t.etat === 'fait' ? 'opacity-50' : ''}>
                      <td className="w-10 px-4 py-1.5 text-xs tabular-nums text-slate-400">{i + 1}</td>
                      {(['titre', 'theme', 'mots_cles'] as const).map(col => <td key={col} className="p-1"><input defaultValue={t[col] ?? ''} onBlur={e => e.target.value !== (t[col] ?? '') && void saveTopic(t.id, { [col]: e.target.value })} className="w-full rounded-md border border-transparent bg-transparent px-3 py-1.5 text-sm text-slate-900 hover:border-slate-200 focus:border-slate-400 focus:bg-white focus:outline-none" /></td>)}
                      <td className="px-2 py-1.5"><select value={t.etat} onChange={e => void saveTopic(t.id, { etat: e.target.value as Topic['etat'] })} className="rounded-md border-0 bg-transparent py-1 text-sm focus:ring-2 focus:ring-slate-200"><option value="a_rediger">À rédiger</option><option value="en_cours">En cours</option><option value="fait">Fait</option></select></td>
                      <td className="whitespace-nowrap px-3 py-1.5 text-right"><button onClick={() => void genTopic(t)} disabled={busy || t.etat === 'fait'} title="Rédiger cet article" className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30"><Sparkles className="h-4 w-4" /></button><button onClick={() => void delTopic(t.id)} aria-label="Supprimer la ligne" className="rounded-md p-1.5 text-slate-300 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            )}
          </Panel>
        </div>
      )}

      {tab === 'workflows' && (
        <div className="space-y-4">
        <label onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); const f2 = e.dataTransfer.files[0]; if (f2) void onJsonFile(f2); }} className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white px-6 py-8 text-center transition-colors hover:border-slate-400 hover:bg-slate-50">
          <FileJson className="h-6 w-6 text-slate-400" /><span className="text-sm font-medium text-slate-700">Déposez un fichier JSON de workflow n8n</span><span className="text-xs text-slate-400">ou cliquez pour parcourir · export depuis n8n : menu du workflow → Download</span>
          <input type="file" accept=".json,application/json" className="hidden" onChange={e => e.target.files?.[0] && void onJsonFile(e.target.files[0])} />
        </label>
        {dropError && <p className="rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">{dropError}</p>}
        {upload && (
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-start justify-between gap-4"><div><p className="text-sm font-semibold text-slate-900">{upload.nom}</p><p className="mt-0.5 text-xs text-slate-500">{upload.nodes} nœuds · {TRIGGER[upload.declenchement as keyof typeof TRIGGER]}</p></div>
              <div className="flex gap-2"><button className={btnGhost} onClick={() => setUpload(null)}>Annuler</button><button className={btn} onClick={() => void saveUpload()}>Enregistrer dans le CRM</button></div></div>
            {upload.secrets.length > 0 && <div className="mt-3 flex gap-2 rounded-lg bg-amber-50 px-3 py-2.5 text-sm text-amber-800"><AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" /><div><p className="font-medium">Ce fichier contient des secrets en clair</p><p className="text-xs">{upload.secrets.join(' · ')}. Remplacez-les par des credentials n8n avant de partager ou de publier ce workflow.</p></div></div>}
            <p className="mt-3 text-xs text-slate-400">Le CRM conserve le fichier (sauvegarde et partage). Pour l'activer, importez-le dans n8n : Workflows → Import from file.</p>
          </div>
        )}
        <Panel>
          {wfs.length === 0 ? <Empty>Aucun workflow enregistré.</Empty> : (
            <ul className="divide-y divide-slate-100">
              {wfs.map(w => (
                <li key={w.id} className="flex items-center gap-4 px-5 py-4">
                  <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-orange-50 text-orange-600"><Workflow className="h-4 w-4" /></span>
                  <span className="min-w-0 flex-1"><span className="block text-sm font-medium text-slate-900">{w.nom}</span><span className="block text-xs text-slate-500">{w.description}</span><span className="mt-1 block text-xs text-slate-400">{TRIGGER[w.declenchement as keyof typeof TRIGGER] ?? w.declenchement}</span></span>
                  <Pill tone={w.actif ? 'green' : 'gray'}>{w.actif ? 'Actif' : 'Brouillon / inactif'}</Pill>
                  {w.n8n_workflow_id && <a href={`${N8N_BASE}${w.n8n_workflow_id}`} target="_blank" rel="noopener noreferrer" className={btnGhost}>Ouvrir dans n8n<ExternalLink className="h-3.5 w-3.5" /></a>}
                  {w.workflow_json && <button onClick={() => downloadWf(w)} title="Télécharger le JSON" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-900"><Download className="h-4 w-4" /></button>}
                  {w.workflow_json && <button onClick={() => void delWf(w.id)} aria-label="Retirer" className="rounded-lg p-2 text-slate-300 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>}
                </li>
              ))}
            </ul>
          )}
        </Panel>
        </div>
      )}
    </div>
  );
}
