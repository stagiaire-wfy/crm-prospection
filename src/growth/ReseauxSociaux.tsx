import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import PageHeader from '../ui/PageHeader';
import InfoTip from '../ui/InfoTip';
import { RESEAUX } from './editorial';
import { Stat, Panel, Empty, btn, btnGhost, Field, TextInput, Select, Th, Td, nf, pct, today } from './kit';

type Row = { id: string; date: string; reseau: string; abonnes: number | null; impressions: number | null; engagements: number | null; clics: number | null; nombre_posts: number | null; notes: string | null };
const CANAUX = ['instagram', 'facebook', 'linkedin', 'tiktok', 'youtube', 'x', 'pinterest'];

// Audience de WebFitYou sur ses propres réseaux (lignes sans client).
export default function ReseauxSociaux() {
  const [rows, setRows] = useState<Row[]>([]);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const [f, setF] = useState({ date: today(), reseau: 'instagram', abonnes: '', impressions: '', engagements: '', clics: '', nombre_posts: '', notes: '' });

  const load = useCallback(async () => {
    const { data, error: e } = await supabase.from('social_metrics').select('*').is('client_id', null).order('date', { ascending: false }).limit(1000);
    if (e) setError(e.message); else { setError(''); setRows((data ?? []) as Row[]); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const byNetwork = useMemo(() => CANAUX.map(r => {
    const list = rows.filter(x => x.reseau === r && x.abonnes != null);
    const [last, prev] = list;
    return { reseau: r, last, delta: last && prev ? (last.abonnes as number) - (prev.abonnes as number) : null };
  }).filter(x => x.last), [rows]);
  const month = today().slice(0, 7);
  const m = rows.filter(r => r.date.startsWith(month));
  const sum = (k: 'impressions' | 'engagements' | 'clics' | 'nombre_posts') => m.reduce((t, r) => t + (r[k] ?? 0), 0);
  const totalFollowers = byNetwork.reduce((t, x) => t + (x.last!.abonnes ?? 0), 0);
  const num = (v: string) => (v === '' ? null : Number(v));

  const save = async () => {
    const { error: e } = await supabase.from('social_metrics').insert({ client_id: null, date: f.date, reseau: f.reseau, abonnes: num(f.abonnes), impressions: num(f.impressions), engagements: num(f.engagements), clics: num(f.clics), nombre_posts: num(f.nombre_posts) ?? 0, notes: f.notes || null, source: 'manuel' });
    if (e) { setError(e.message); return; }
    setF({ ...f, abonnes: '', impressions: '', engagements: '', clics: '', nombre_posts: '', notes: '' }); setOpen(false); void load();
  };

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title={<span className="inline-flex items-center gap-2">Réseaux sociaux WebFitYou<InfoTip text="Suivez l'audience de vos propres comptes (abonnés, impressions, engagements, clics). Saisissez un relevé par réseau, par exemple chaque semaine, pour voir l'évolution." /></span>}
        subtitle="Votre audience et vos résultats sur vos propres réseaux."
        actions={<button className={btn} onClick={() => setOpen(o => !o)}><Plus className="h-4 w-4" />Nouveau relevé</button>}
      />
      {error && <p className="mb-4 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Abonnés (total)" value={nf(totalFollowers)} /><Stat label="Impressions (mois)" value={nf(sum('impressions'))} />
        <Stat label="Engagements (mois)" value={nf(sum('engagements'))} hint={sum('impressions') ? `${pct((sum('engagements') / sum('impressions')) * 100)} d'engagement` : undefined} />
        <Stat label="Clics (mois)" value={nf(sum('clics'))} /><Stat label="Publications (mois)" value={nf(sum('nombre_posts'))} />
      </div>
      {open && (
        <div className="mb-5 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3 lg:grid-cols-4">
          <Field label="Date"><TextInput type="date" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} /></Field>
          <Field label="Réseau"><Select value={f.reseau} onChange={e => setF({ ...f, reseau: e.target.value })}>{CANAUX.map(c => <option key={c} value={c}>{RESEAUX[c].label}</option>)}</Select></Field>
          <Field label="Abonnés"><TextInput type="number" min={0} value={f.abonnes} onChange={e => setF({ ...f, abonnes: e.target.value })} /></Field>
          <Field label="Publications"><TextInput type="number" min={0} value={f.nombre_posts} onChange={e => setF({ ...f, nombre_posts: e.target.value })} /></Field>
          <Field label="Impressions"><TextInput type="number" min={0} value={f.impressions} onChange={e => setF({ ...f, impressions: e.target.value })} /></Field>
          <Field label="Engagements"><TextInput type="number" min={0} value={f.engagements} onChange={e => setF({ ...f, engagements: e.target.value })} /></Field>
          <Field label="Clics"><TextInput type="number" min={0} value={f.clics} onChange={e => setF({ ...f, clics: e.target.value })} /></Field>
          <Field label="Notes"><TextInput value={f.notes} onChange={e => setF({ ...f, notes: e.target.value })} /></Field>
          <div className="flex gap-2 sm:col-span-3 lg:col-span-4"><button className={btn} onClick={() => void save()}>Enregistrer</button><button className={btnGhost} onClick={() => setOpen(false)}>Annuler</button></div>
        </div>
      )}
      {byNetwork.length > 0 && (
        <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {byNetwork.map(({ reseau, last, delta }) => (
            <div key={reseau} className="rounded-xl border border-slate-200 bg-white p-4">
              <span className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium ${RESEAUX[reseau].chip}`}>{RESEAUX[reseau].label}</span>
              <p className="mt-3 text-2xl font-semibold tracking-tight text-slate-900">{nf(last!.abonnes ?? 0)}</p>
              <p className="mt-1 text-xs text-slate-400">abonnés{delta != null && <span className={`ml-2 font-medium ${delta >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>{delta >= 0 ? '+' : ''}{nf(delta)} depuis le relevé précédent</span>}</p>
            </div>
          ))}
        </div>
      )}
      <Panel title="Historique des relevés">
        {rows.length === 0 ? <Empty>Aucun relevé. Ajoutez le premier pour suivre votre audience.</Empty> : (
          <div className="overflow-x-auto"><table className="min-w-full divide-y divide-slate-100">
            <thead className="bg-slate-50"><tr><Th>Date</Th><Th>Réseau</Th><Th right>Abonnés</Th><Th right>Impressions</Th><Th right>Engagements</Th><Th right>Clics</Th><Th right>Posts</Th><Th /></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map(r => (
                <tr key={r.id}>
                  <Td muted>{new Date(r.date).toLocaleDateString('fr-FR')}</Td><Td>{RESEAUX[r.reseau]?.label ?? r.reseau}</Td>
                  <Td right>{r.abonnes != null ? nf(r.abonnes) : '–'}</Td><Td right>{r.impressions != null ? nf(r.impressions) : '–'}</Td><Td right>{r.engagements != null ? nf(r.engagements) : '–'}</Td><Td right>{r.clics != null ? nf(r.clics) : '–'}</Td><Td right>{r.nombre_posts ?? '–'}</Td>
                  <Td right><button aria-label="Supprimer" onClick={async () => { await supabase.from('social_metrics').delete().eq('id', r.id); void load(); }} className="text-slate-300 hover:text-red-600"><Trash2 className="h-4 w-4" /></button></Td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
      </Panel>
    </div>
  );
}
