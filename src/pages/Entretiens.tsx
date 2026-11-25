import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowUp, Check, ClipboardCopy, Mic, MicOff, Plus, Trash2, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import PageHeader from '../ui/PageHeader';
import InfoTip from '../ui/InfoTip';
import { SEEDS, TYPES, type InterviewType } from '../lib/interviewTemplates';
import { useDictation } from '../lib/dictation';
import InterviewRecorder, { removeInterviewAudio } from '../components/InterviewRecorder';

type Interview = { id: string; type: InterviewType; titre: string; personne: string | null; contexte: string | null; date_prevue: string | null; statut: 'prepare' | 'realise' | 'archive'; note_globale: number | null; decision: string | null; notes_generales: string | null; created_at: string };
type Question = { id: string; interview_id: string; ordre: number; categorie: string; question: string; actif: boolean; reponse: string | null; note: number | null };
type Tab = 'preparation' | 'reponses' | 'enregistrement' | 'synthese';

const STATUT = { prepare: { label: 'En préparation', cls: 'bg-slate-100 text-slate-600' }, realise: { label: 'Réalisé', cls: 'bg-emerald-50 text-emerald-700' }, archive: { label: 'Archivé', cls: 'bg-slate-100 text-slate-400' } } as const;
const input = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm placeholder:text-slate-400 focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-200';
const dateFr = (iso: string | null) => (iso ? new Date(iso).toLocaleString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Date à définir');
const toInputDate = (iso: string | null) => { if (!iso) return ''; const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };

function Rating({ value, onChange, label }: { value: number | null; onChange: (v: number | null) => void; label: string }) {
  return (
    <div className="inline-flex items-center gap-1" role="group" aria-label={label}>
      {[1, 2, 3, 4, 5].map(n => <button key={n} type="button" onClick={() => onChange(value === n ? null : n)} aria-label={`${n} sur 5`} className={`h-6 w-6 rounded-full border text-[11px] font-medium transition-colors ${value != null && n <= value ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 text-slate-400 hover:border-slate-400'}`}>{n}</button>)}
    </div>
  );
}

export default function Entretiens() {
  const [list, setList] = useState<Interview[]>([]);
  const [stats, setStats] = useState<Record<string, { total: number; done: number }>>({});
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const [a, b] = await Promise.all([supabase.from('interviews').select('*').order('created_at', { ascending: false }), supabase.from('interview_questions').select('interview_id, actif, reponse').limit(10000)]);
    if (a.error || b.error) { setError((a.error ?? b.error)!.message); setLoading(false); return; }
    const st: Record<string, { total: number; done: number }> = {};
    (b.data ?? []).forEach(q => { if (!q.actif) return; const s = (st[q.interview_id] ??= { total: 0, done: 0 }); s.total++; if ((q.reponse ?? '').trim()) s.done++; });
    setError(''); setList((a.data ?? []) as Interview[]); setStats(st); setLoading(false);
  }, []);
  useEffect(() => { void load(); }, [load]);

  if (openId) return <Detail id={openId} onBack={() => { setOpenId(null); void load(); }} />;

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title={<span className="inline-flex items-center gap-2">Préparation d'entretiens<InfoTip text="Préparez vos entretiens avec une banque de questions classiques (recrutement, découverte client, suivi), notez les réponses pendant l'échange (ou dictez-les au micro) et gardez une synthèse. Vous pouvez aussi enregistrer la conversation, la faire retranscrire puis résumer par l'IA. Réservé aux administrateurs." /></span>}
        subtitle="Recrutement, découverte client, suivi : préparez, menez et gardez une trace."
        actions={<button onClick={() => setCreating(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800"><Plus className="h-4 w-4" />Nouvel entretien</button>}
      />
      {error && <p className="mb-4 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}
      {loading ? <div className="h-40 animate-pulse rounded-xl bg-slate-50" /> : list.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center"><Mic className="mx-auto mb-3 h-6 w-6 text-slate-300" /><p className="text-sm font-medium text-slate-700">Aucun entretien pour l'instant</p><p className="mt-1 text-sm text-slate-400">Créez-en un : les questions classiques sont préparées pour vous.</p></div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {list.map(i => { const s = stats[i.id] ?? { total: 0, done: 0 }; return (
            <li key={i.id}><button onClick={() => setOpenId(i.id)} className="flex h-full w-full flex-col rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-slate-300 hover:bg-slate-50">
              <div className="flex items-start justify-between gap-2"><span className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">{TYPES[i.type].label}</span><span className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${STATUT[i.statut].cls}`}>{STATUT[i.statut].label}</span></div>
              <p className="mt-3 text-sm font-semibold text-slate-900">{i.titre}</p>
              <p className="mt-0.5 text-xs text-slate-500">{[i.personne, i.contexte].filter(Boolean).join(' · ') || 'Aucun participant renseigné'}</p>
              <p className="mt-0.5 text-xs text-slate-400">{dateFr(i.date_prevue)}</p>
              <div className="mt-4"><div className="mb-1 flex justify-between text-[11px] text-slate-400"><span>Réponses notées</span><span>{s.done} / {s.total}</span></div><div className="h-1.5 rounded-full bg-slate-100"><div className="h-1.5 rounded-full bg-slate-900" style={{ width: `${s.total ? (s.done / s.total) * 100 : 0}%` }} /></div></div>
            </button></li>
          ); })}
        </ul>
      )}
      {creating && <CreateDialog onClose={() => setCreating(false)} onCreated={id => { setCreating(false); setOpenId(id); }} />}
    </div>
  );
}

function CreateDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const [type, setType] = useState<InterviewType>('recrutement');
  const [titre, setTitre] = useState('');
  const [personne, setPersonne] = useState('');
  const [contexte, setContexte] = useState('');
  const [date, setDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const t = TYPES[type];
  const create = async () => {
    setBusy(true); setError('');
    const { data, error: e } = await supabase.from('interviews').insert({ type, titre: titre.trim() || `${t.label}${personne ? ` · ${personne}` : ''}`, personne: personne.trim() || null, contexte: contexte.trim() || null, date_prevue: date ? new Date(date).toISOString() : null }).select('id').single();
    if (e || !data) { setError(e?.message ?? 'Création impossible.'); setBusy(false); return; }
    const { error: qe } = await supabase.from('interview_questions').insert(SEEDS[type].map((q, i) => ({ interview_id: data.id, ordre: i, categorie: q.categorie, question: q.question })));
    setBusy(false);
    if (qe) { setError(qe.message); return; }
    onCreated(data.id);
  };
  return (
    <div className="fixed inset-0 z-[1200] flex items-end justify-center bg-black/30 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div onClick={e => e.stopPropagation()} className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white shadow-xl sm:rounded-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3"><h2 className="text-sm font-semibold text-slate-900">Nouvel entretien</h2><button aria-label="Fermer" onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button></div>
        <div className="space-y-4 p-5">
          <div><span className="mb-1.5 block text-[13px] font-medium text-slate-700">Type d'entretien</span>
            <div className="grid gap-2">{(Object.keys(TYPES) as InterviewType[]).map(k => <button key={k} onClick={() => setType(k)} className={`rounded-lg border px-3 py-2.5 text-left ${type === k ? 'border-slate-900 bg-slate-50' : 'border-slate-200 hover:bg-slate-50'}`}><span className="block text-sm font-medium text-slate-900">{TYPES[k].label}</span><span className="block text-xs text-slate-500">{TYPES[k].hint}{SEEDS[k].length > 1 ? ` · ${SEEDS[k].length} questions préparées` : ''}</span></button>)}</div></div>
          <label className="block"><span className="mb-1 block text-[13px] font-medium text-slate-700">Titre <span className="font-normal text-slate-400">(facultatif)</span></span><input className={input} value={titre} onChange={e => setTitre(e.target.value)} placeholder={`${t.label}…`} /></label>
          <div className="grid gap-3 sm:grid-cols-2"><label className="block"><span className="mb-1 block text-[13px] font-medium text-slate-700">{t.personneLabel}</span><input className={input} value={personne} onChange={e => setPersonne(e.target.value)} /></label><label className="block"><span className="mb-1 block text-[13px] font-medium text-slate-700">{t.contexteLabel}</span><input className={input} value={contexte} onChange={e => setContexte(e.target.value)} /></label></div>
          <label className="block"><span className="mb-1 block text-[13px] font-medium text-slate-700">Date et heure</span><input type="datetime-local" className={input} value={date} onChange={e => setDate(e.target.value)} /></label>
          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3"><button onClick={onClose} className="rounded-lg px-3.5 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100">Annuler</button><button onClick={() => void create()} disabled={busy} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50">Créer et préparer</button></div>
      </div>
    </div>
  );
}

function Detail({ id, onBack }: { id: string; onBack: () => void }) {
  const [iv, setIv] = useState<Interview | null>(null);
  const [qs, setQs] = useState<Question[]>([]);
  const [tab, setTab] = useState<Tab>('preparation');
  const [saved, setSaved] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [copied, setCopied] = useState(false);
  const [target, setTarget] = useState<string | null>(null); // 'q:<id>' ou 'notes'
  const [aiSummary, setAiSummary] = useState('');
  const [recording, setRecording] = useState(false);
  const dirtyQ = useRef(new Set<string>());
  const dirtyIv = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const state = useRef({ iv, qs });
  state.current = { iv, qs };

  const load = useCallback(async () => {
    const [a, b] = await Promise.all([supabase.from('interviews').select('*').eq('id', id).single(), supabase.from('interview_questions').select('*').eq('interview_id', id).order('ordre')]);
    if (a.data) setIv(a.data as Interview); setQs((b.data ?? []) as Question[]);
  }, [id]);
  useEffect(() => { void load(); }, [load]);

  const flush = useCallback(async () => {
    const { iv: cur, qs: all } = state.current;
    setSaved('saving');
    try {
      if (dirtyIv.current && cur) { dirtyIv.current = false; const { error } = await supabase.from('interviews').update({ titre: cur.titre, personne: cur.personne, contexte: cur.contexte, date_prevue: cur.date_prevue, statut: cur.statut, note_globale: cur.note_globale, decision: cur.decision, notes_generales: cur.notes_generales, updated_at: new Date().toISOString() }).eq('id', cur.id); if (error) throw error; }
      for (const qid of [...dirtyQ.current]) { dirtyQ.current.delete(qid); const q = all.find(x => x.id === qid); if (!q) continue; const { error } = await supabase.from('interview_questions').update({ ordre: q.ordre, categorie: q.categorie, question: q.question, actif: q.actif, reponse: q.reponse, note: q.note }).eq('id', qid); if (error) throw error; }
      setSaved('saved');
    } catch { setSaved('error'); }
  }, []);
  const queue = () => { setSaved('saving'); clearTimeout(timer.current); timer.current = setTimeout(() => void flush(), 900); };
  useEffect(() => () => { clearTimeout(timer.current); void flush(); }, [flush]);

  const patchIv = (p: Partial<Interview>) => { setIv(c => (c ? { ...c, ...p } : c)); dirtyIv.current = true; queue(); };
  const patchQ = (qid: string, p: Partial<Question>) => { setQs(c => c.map(q => (q.id === qid ? { ...q, ...p } : q))); dirtyQ.current.add(qid); queue(); };

  const dict = useDictation(text => {
    if (!target) return;
    if (target === 'notes') patchIv({ notes_generales: `${(state.current.iv?.notes_generales ?? '').trimEnd()} ${text}`.trim() });
    else { const qid = target.slice(2); const q = state.current.qs.find(x => x.id === qid); patchQ(qid, { reponse: `${(q?.reponse ?? '').trimEnd()} ${text}`.trim() }); }
  });
  const toggleMic = (t: string) => { if (dict.listening && target === t) { dict.stop(); setTarget(null); } else { dict.stop(); setTarget(t); setTimeout(() => dict.start(), 80); } };

  const addQuestion = async (categorie: string) => {
    const { data } = await supabase.from('interview_questions').insert({ interview_id: id, ordre: (qs[qs.length - 1]?.ordre ?? 0) + 1, categorie, question: 'Nouvelle question' }).select('*').single();
    if (data) setQs(c => [...c, data as Question]);
  };
  const removeQ = async (qid: string) => { if (!confirm('Supprimer cette question et sa réponse ?')) return; await supabase.from('interview_questions').delete().eq('id', qid); setQs(c => c.filter(q => q.id !== qid)); };
  const move = (qid: string, dir: -1 | 1) => {
    const idx = qs.findIndex(q => q.id === qid), j = idx + dir; if (j < 0 || j >= qs.length) return;
    const a = qs[idx], b = qs[j]; const next = [...qs]; next[idx] = { ...b, ordre: a.ordre }; next[j] = { ...a, ordre: b.ordre }; setQs(next); dirtyQ.current.add(a.id); dirtyQ.current.add(b.id); queue();
  };
  const removeInterview = async () => { if (!confirm('Supprimer cet entretien, ses questions et ses réponses ?\n\nCette action est définitive.')) return; const audioError = await removeInterviewAudio(id); if (audioError) { alert(`Fichiers audio non supprimés : ${audioError}`); return; } await supabase.from('interviews').delete().eq('id', id); onBack(); };

  const categories = useMemo(() => [...new Set(qs.map(q => q.categorie))], [qs]);
  const active = qs.filter(q => q.actif);
  const answered = active.filter(q => (q.reponse ?? '').trim()).length;
  const report = () => iv ? [`${iv.titre}`, `${TYPES[iv.type].label}${iv.personne ? ` · ${iv.personne}` : ''}${iv.contexte ? ` · ${iv.contexte}` : ''}`, dateFr(iv.date_prevue), '', ...categories.flatMap(c => { const items = active.filter(q => q.categorie === c); return items.length ? [`## ${c}`, ...items.flatMap(q => [`Q : ${q.question}`, `R : ${(q.reponse ?? '').trim() || '(sans réponse)'}${q.note ? `  [${q.note}/5]` : ''}`, '']) ] : []; }), '## Synthèse', iv.note_globale ? `Note globale : ${iv.note_globale}/5` : '', iv.decision ? `Décision : ${iv.decision}` : '', iv.notes_generales ?? '', ...(aiSummary.trim() ? ['', '## Résumé de l\'enregistrement', aiSummary.trim()] : [])].filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n') : '';

  if (!iv) return <div className="mx-auto max-w-5xl"><div className="h-64 animate-pulse rounded-xl bg-slate-50" /></div>;
  const t = TYPES[iv.type];
  const micBtn = (tgt: string, label: string) => (
    <button type="button" onClick={() => toggleMic(tgt)} aria-pressed={dict.listening && target === tgt} title={dict.listening && target === tgt ? 'Arrêter la dictée' : 'Dicter la réponse'} className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${dict.listening && target === tgt ? 'border-red-300 bg-red-50 text-red-700' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
      {dict.listening && target === tgt ? <><span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-60" /><span className="relative inline-flex h-2 w-2 rounded-full bg-red-500" /></span><MicOff className="h-3.5 w-3.5" />Arrêter</> : <><Mic className="h-3.5 w-3.5" />{label}</>}
    </button>
  );

  return (
    <div className="mx-auto max-w-4xl pb-16">
      <button onClick={() => { if (!recording || confirm('Un enregistrement est en cours. L\'arrêter et quitter la fiche ?')) onBack(); }} className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-900"><ArrowLeft className="h-4 w-4" />Entretiens</button>
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <input value={iv.titre} onChange={e => patchIv({ titre: e.target.value })} aria-label="Titre" className="w-full bg-transparent text-2xl font-semibold tracking-tight text-slate-900 focus:outline-none" />
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
            <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">{t.label}</span>
            <input value={iv.personne ?? ''} onChange={e => patchIv({ personne: e.target.value })} placeholder={t.personneLabel} className="w-36 rounded-md border border-transparent px-2 py-1 hover:border-slate-200 focus:border-slate-300 focus:outline-none" />
            <input value={iv.contexte ?? ''} onChange={e => patchIv({ contexte: e.target.value })} placeholder={t.contexteLabel} className="w-40 rounded-md border border-transparent px-2 py-1 hover:border-slate-200 focus:border-slate-300 focus:outline-none" />
            <input type="datetime-local" value={toInputDate(iv.date_prevue)} onChange={e => patchIv({ date_prevue: e.target.value ? new Date(e.target.value).toISOString() : null })} className="rounded-md border border-transparent px-2 py-1 text-slate-600 hover:border-slate-200 focus:border-slate-300 focus:outline-none" />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-400">{saved === 'saving' ? 'Enregistrement…' : saved === 'saved' ? 'Enregistré' : saved === 'error' ? 'Échec de l\'enregistrement' : ''}</span>
          <select value={iv.statut} onChange={e => patchIv({ statut: e.target.value as Interview['statut'] })} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"><option value="prepare">En préparation</option><option value="realise">Réalisé</option><option value="archive">Archivé</option></select>
          <button onClick={() => void removeInterview()} aria-label="Supprimer l'entretien" className="rounded-lg border border-slate-300 bg-white p-2 text-slate-400 hover:border-red-200 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
        </div>
      </div>

      <nav className="mb-5 flex gap-1 border-b border-slate-200">
        {([['preparation', 'Préparation', `${active.length} questions`], ['reponses', 'Réponses', `${answered}/${active.length}`], ['enregistrement', 'Enregistrement', recording ? '● en cours' : ''], ['synthese', 'Synthèse', '']] as [Tab, string, string][]).map(([k, label, badge]) => (
          <button key={k} onClick={() => { if (k === 'enregistrement') { dict.stop(); setTarget(null); } setTab(k); }} className={`-mb-px inline-flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm ${tab === k ? 'border-slate-900 font-medium text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-900'}`}>{label}{badge && <span className="text-xs text-slate-400">{badge}</span>}</button>
        ))}
      </nav>

      {tab === 'preparation' && (
        <div className="space-y-6">
          <p className="text-sm text-slate-500">Adaptez la liste : modifiez une question, décochez celles à ne pas poser, réordonnez, ajoutez les vôtres.</p>
          {categories.map(cat => (
            <section key={cat}>
              <h3 className="mb-2 flex items-center justify-between text-xs font-medium text-slate-500"><span>{cat}</span><button onClick={() => void addQuestion(cat)} className="inline-flex items-center gap-1 text-slate-400 hover:text-slate-900"><Plus className="h-3.5 w-3.5" />Ajouter</button></h3>
              <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
                {qs.filter(q => q.categorie === cat).map(q => (
                  <li key={q.id} className="group flex items-start gap-3 px-4 py-2.5">
                    <button onClick={() => patchQ(q.id, { actif: !q.actif })} aria-label={q.actif ? 'Ne pas poser' : 'Poser'} className={`mt-1.5 flex h-4 w-4 flex-shrink-0 items-center justify-center rounded border ${q.actif ? 'border-slate-900 bg-slate-900' : 'border-slate-300'}`}>{q.actif && <Check className="h-3 w-3 text-white" />}</button>
                    <textarea value={q.question} rows={1} onChange={e => patchQ(q.id, { question: e.target.value })} className={`min-w-0 flex-1 resize-none bg-transparent py-1 text-sm focus:outline-none ${q.actif ? 'text-slate-900' : 'text-slate-400 line-through'}`} style={{ fieldSizing: 'content' } as React.CSSProperties} />
                    <div className="flex flex-shrink-0 items-center opacity-0 transition-opacity group-hover:opacity-100">
                      <button onClick={() => move(q.id, -1)} aria-label="Monter" className="rounded p-1 text-slate-400 hover:bg-slate-100"><ArrowUp className="h-3.5 w-3.5" /></button>
                      <button onClick={() => move(q.id, 1)} aria-label="Descendre" className="rounded p-1 text-slate-400 hover:bg-slate-100"><ArrowDown className="h-3.5 w-3.5" /></button>
                      <button onClick={() => void removeQ(q.id)} aria-label="Supprimer" className="rounded p-1 text-slate-300 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <button onClick={() => { const c = prompt('Nom de la nouvelle catégorie'); if (c?.trim()) void addQuestion(c.trim()); }} className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-slate-300 px-3.5 py-2 text-sm text-slate-500 hover:border-slate-400 hover:text-slate-900"><Plus className="h-4 w-4" />Nouvelle catégorie</button>
        </div>
      )}

      {tab === 'reponses' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600"><span>{answered} réponse{answered > 1 ? 's' : ''} sur {active.length}. Tapez vos notes ou utilisez le micro : la dictée est retranscrite dans la case.</span><InfoTip align="right" text="La dictée utilise la reconnaissance vocale du navigateur (Chrome, Edge ou Safari), qui peut envoyer l'audio à un service en ligne. Évitez de dicter des informations très sensibles. Vérifiez toujours la retranscription." /></div>
          {!dict.supported && <p className="rounded-lg bg-amber-50 px-4 py-2.5 text-sm text-amber-800">La dictée n'est pas disponible sur ce navigateur. Utilisez Chrome, Edge ou Safari pour l'activer.</p>}
          {dict.error && <p className="rounded-lg bg-red-50 px-4 py-2.5 text-sm text-red-700">{dict.error}</p>}
          {categories.map(cat => { const items = active.filter(q => q.categorie === cat); if (!items.length) return null; return (
            <section key={cat}>
              <h3 className="mb-2 text-xs font-medium text-slate-500">{cat}</h3>
              <div className="space-y-3">{items.map(q => (
                <article key={q.id} className={`rounded-xl border bg-white p-4 ${dict.listening && target === `q:${q.id}` ? 'border-red-300 ring-2 ring-red-100' : 'border-slate-200'}`}>
                  <p className="text-sm font-medium text-slate-900">{q.question}</p>
                  <textarea value={q.reponse ?? ''} onChange={e => patchQ(q.id, { reponse: e.target.value })} rows={3} placeholder="Notez la réponse…" className="mt-2 w-full resize-y rounded-lg border border-slate-200 px-3 py-2 text-sm placeholder:text-slate-300 focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-200" />
                  {dict.listening && target === `q:${q.id}` && dict.interim && <p className="mt-1 text-sm italic text-slate-400">{dict.interim}…</p>}
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">{dict.supported ? micBtn(`q:${q.id}`, 'Dicter') : <span />}<div className="flex items-center gap-2 text-xs text-slate-400">Appréciation<Rating value={q.note} onChange={v => patchQ(q.id, { note: v })} label="Appréciation de la réponse" /></div></div>
                </article>
              ))}</div>
            </section>
          ); })}
          {active.length === 0 && <p className="py-10 text-center text-sm text-slate-400">Aucune question active. Cochez-en dans l'onglet Préparation.</p>}
        </div>
      )}

      {/* Toujours monté : l'enregistrement continue quand on change d'onglet. */}
      <div hidden={tab !== 'enregistrement'}>
        <InterviewRecorder interviewId={id} typeLabel={t.label} titre={iv.titre} questions={active.map(q => q.question)} onSummary={setAiSummary} onRecordingChange={setRecording} />
      </div>

      {tab === 'synthese' && (
        <div className="space-y-5">
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div><span className="mb-1.5 flex items-center gap-1.5 text-[13px] font-medium text-slate-700">Note globale<InfoTip text="Votre impression d'ensemble sur 5, à remplir à chaud après l'entretien." /></span><Rating value={iv.note_globale} onChange={v => patchIv({ note_globale: v })} label="Note globale" /></div>
              <div><span className="mb-1.5 block text-[13px] font-medium text-slate-700">Décision / prochaine étape</span><div className="flex flex-wrap gap-1.5">{t.decisions.map(d => <button key={d} onClick={() => patchIv({ decision: iv.decision === d ? null : d })} className={`rounded-full border px-3 py-1 text-[13px] ${iv.decision === d ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>{d}</button>)}</div></div>
            </div>
          </section>
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="mb-2 flex items-center justify-between"><h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">Notes générales et retranscription libre<InfoTip text="Un espace libre : impressions, points d'attention, ou dictée continue de l'échange." /></h3>{dict.supported && micBtn('notes', 'Dicter')}</div>
            <textarea value={iv.notes_generales ?? ''} onChange={e => patchIv({ notes_generales: e.target.value })} rows={9} placeholder="Impressions, points forts, points d'attention, suites à donner…" className="w-full resize-y rounded-lg border border-slate-200 px-3 py-2 text-sm placeholder:text-slate-300 focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-200" />
            {dict.listening && target === 'notes' && dict.interim && <p className="mt-1 text-sm italic text-slate-400">{dict.interim}…</p>}
            {dict.error && <p className="mt-2 text-sm text-red-600">{dict.error}</p>}
          </section>
          <div className="flex justify-end"><button onClick={async () => { await navigator.clipboard.writeText(report()); setCopied(true); setTimeout(() => setCopied(false), 1800); }} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">{copied ? <Check className="h-4 w-4 text-emerald-600" /> : <ClipboardCopy className="h-4 w-4" />}Copier le compte rendu complet</button></div>
        </div>
      )}
    </div>
  );
}
