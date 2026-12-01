import { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { supabase } from '../lib/supabase';
import PageHeader from '../ui/PageHeader';
import SeoDashboard from './SeoDashboard';
import GenAiPanel from './GenAiPanel';
import { Stat, Panel, Empty, btn, btnGhost, Field, TextInput, Select, Th, Td, Pill, today, pct } from './kit';

type Check = { id: string; date: string; type: 'seo' | 'geo'; moteur: string; requete: string; position: number | null; cite: boolean; url: string | null; notes: string | null };
const MOTEURS = { seo: ['google', 'bing'], geo: ['chatgpt', 'perplexity', 'gemini', 'ai_overviews', 'claude'] } as const;

export default function VisibiliteSeoGeo() {
  const [rows, setRows] = useState<Check[]>([]);
  const [tab, setTab] = useState<'seo' | 'geo'>('geo');
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ date: today(), moteur: 'chatgpt', requete: '', position: '', cite: false, url: '', notes: '' });

  const load = useCallback(async () => {
    const { data, error: e } = await supabase.from('own_visibility_checks').select('*').order('date', { ascending: false }).limit(500);
    if (e) setError(e.message); else setRows((data ?? []) as Check[]);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const mine = rows.filter(r => r.type === tab);
  const cited = mine.filter(r => r.cite).length;
  const positions = mine.filter(r => r.position != null).map(r => r.position as number);
  const avg = positions.length ? positions.reduce((a, b) => a + b, 0) / positions.length : null;

  const save = async () => {
    if (!form.requete.trim()) return;
    const { error: e } = await supabase.from('own_visibility_checks').insert({
      date: form.date, type: tab, moteur: form.moteur, requete: form.requete.trim(),
      position: form.position ? Number(form.position) : null, cite: tab === 'geo' ? form.cite : (form.position ? Number(form.position) <= 10 : false),
      url: form.url || null, notes: form.notes || null,
    });
    if (e) { setError(e.message); return; }
    setForm({ ...form, requete: '', position: '', cite: false, url: '', notes: '' });
    setOpen(false);
    void load();
  };
  const remove = async (id: string) => { await supabase.from('own_visibility_checks').delete().eq('id', id); void load(); };

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Visibilité SEO & GEO"
        subtitle="Suivez la présence de WebFitYou dans Google et dans les réponses des IA (ChatGPT, Perplexity, Gemini…)."
        actions={<button className={btn} onClick={() => { setOpen(o => !o); setForm(f => ({ ...f, moteur: MOTEURS[tab][0] })); }}><Plus className="h-4 w-4" />Nouveau relevé</button>}
      />
      <div className="mb-5 inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-sm">
        {(['geo', 'seo'] as const).map(t => (
          <button key={t} onClick={() => { setTab(t); setOpen(false); }} className={`rounded-md px-3.5 py-1.5 font-medium ${tab === t ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900'}`}>
            {t === 'geo' ? 'GEO · Moteurs IA' : 'SEO · Google'}
          </button>
        ))}
      </div>
      {error && <p className="mb-4 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}
      {tab === 'geo' ? <GenAiPanel /> : <div className="mb-5"><SeoDashboard /></div>}
      <h2 className="mb-3 text-sm font-semibold text-slate-900">{tab === 'geo' ? 'Relevés manuels dans les IA' : 'Relevés manuels de positions'}</h2>
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Relevés" value={mine.length} />
        {tab === 'geo'
          ? <Stat label="Taux de citation" value={mine.length ? pct((cited / mine.length) * 100) : '–'} hint={`${cited} réponse(s) citant WebFitYou`} />
          : <Stat label="Position moyenne" value={avg ? avg.toFixed(1).replace('.', ',') : '–'} hint="Sur les relevés classés" />}
        {tab === 'seo' && <Stat label="Top 10" value={positions.filter(p => p <= 10).length} hint="Requêtes en première page" />}
        <Stat label="Dernier relevé" value={mine[0] ? new Date(mine[0].date).toLocaleDateString('fr-FR') : '–'} />
      </div>
      {open && (
        <div className="mb-5 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Date"><TextInput type="date" value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} /></Field>
          <Field label="Moteur"><Select value={form.moteur} onChange={e => setForm({ ...form, moteur: e.target.value })}>{MOTEURS[tab].map(m => <option key={m}>{m}</option>)}</Select></Field>
          <div className="sm:col-span-2"><Field label={tab === 'geo' ? 'Prompt posé à l\'IA' : 'Mot-clé'}><TextInput value={form.requete} onChange={e => setForm({ ...form, requete: e.target.value })} placeholder={tab === 'geo' ? 'Quelle agence SEO recommander à Lyon ?' : 'agence seo lyon'} /></Field></div>
          {tab === 'seo'
            ? <Field label="Position"><TextInput type="number" min={1} value={form.position} onChange={e => setForm({ ...form, position: e.target.value })} /></Field>
            : <Field label="WebFitYou cité ?"><Select value={form.cite ? 'oui' : 'non'} onChange={e => setForm({ ...form, cite: e.target.value === 'oui' })}><option value="non">Non</option><option value="oui">Oui</option></Select></Field>}
          <Field label="URL citée / classée"><TextInput value={form.url} onChange={e => setForm({ ...form, url: e.target.value })} placeholder="https://" /></Field>
          <div className="sm:col-span-2"><Field label="Notes"><TextInput value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} /></Field></div>
          <div className="flex gap-2 sm:col-span-2 lg:col-span-4"><button className={btn} onClick={() => void save()}>Enregistrer</button><button className={btnGhost} onClick={() => setOpen(false)}>Annuler</button></div>
        </div>
      )}
      <Panel>
        {mine.length === 0 ? <Empty>Aucun relevé pour l'instant. Ajoutez votre premier relevé pour suivre l'évolution.</Empty> : (
          <div className="overflow-x-auto"><table className="min-w-full divide-y divide-slate-100">
            <thead className="bg-slate-50"><tr><Th>Date</Th><Th>Moteur</Th><Th>{tab === 'geo' ? 'Prompt' : 'Mot-clé'}</Th><Th>{tab === 'geo' ? 'Cité' : 'Position'}</Th><Th /></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {mine.map(r => (
                <tr key={r.id}>
                  <Td muted>{new Date(r.date).toLocaleDateString('fr-FR')}</Td><Td>{r.moteur}</Td><Td>{r.requete}</Td>
                  <Td>{tab === 'geo' ? <Pill tone={r.cite ? 'green' : 'gray'}>{r.cite ? 'Cité' : 'Absent'}</Pill> : (r.position ? <Pill tone={r.position <= 10 ? 'green' : 'amber'}>#{r.position}</Pill> : '–')}</Td>
                  <Td right><button onClick={() => void remove(r.id)} className="text-xs text-slate-400 hover:text-red-600">Supprimer</button></Td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
      </Panel>
    </div>
  );
}
