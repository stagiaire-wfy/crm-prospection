import { useCallback, useEffect, useState } from 'react';
import { Plus, ExternalLink } from 'lucide-react';
import { supabase } from '../lib/supabase';
import PageHeader from '../ui/PageHeader';
import { Stat, Panel, Empty, btn, btnGhost, Field, TextInput, Select, Th, Td, Pill, nf, today } from './kit';

type Site = { id: string; client_id: string; nom: string; url: string; cms: string | null; hebergeur: string | null; statut: string; clients?: { prenom: string; nom: string; entreprise: string | null } | null };
type SiteStat = { site_id: string; date: string; visiteurs: number | null; leads: number | null; score_mobile: number | null; score_desktop: number | null };
type ClientRow = { id: string; prenom: string; nom: string; entreprise: string | null };
const STATUTS: Record<string, [string, 'green' | 'amber' | 'red' | 'gray']> = { en_creation: ['En création', 'gray'], en_ligne: ['En ligne', 'green'], maintenance: ['Maintenance', 'amber'], hors_ligne: ['Hors ligne', 'red'] };
const score = (n: number | null) => n == null ? '–' : <Pill tone={n >= 90 ? 'green' : n >= 50 ? 'amber' : 'red'}>{n}</Pill>;

export default function SitesClients() {
  const [sites, setSites] = useState<Site[]>([]);
  const [stats, setStats] = useState<SiteStat[]>([]);
  const [clients, setClients] = useState<ClientRow[]>([]);
  const [mode, setMode] = useState<'none' | 'site' | 'stats'>('none');
  const [error, setError] = useState('');
  const [f, setF] = useState({ client_id: '', nom: '', url: '', cms: '', hebergeur: '', statut: 'en_ligne' });
  const [g, setG] = useState({ site_id: '', date: today(), visiteurs: '', leads: '', score_mobile: '', score_desktop: '' });

  const load = useCallback(async () => {
    const [a, b, c] = await Promise.all([
      supabase.from('client_sites').select('*, clients(prenom, nom, entreprise)').order('created_at', { ascending: false }),
      supabase.from('client_site_stats').select('*').order('date', { ascending: false }).limit(2000),
      supabase.from('clients').select('id, prenom, nom, entreprise').order('nom'),
    ]);
    if (a.error || b.error || c.error) { setError((a.error ?? b.error ?? c.error)!.message); return; }
    setSites((a.data ?? []) as Site[]); setStats((b.data ?? []) as SiteStat[]); setClients((c.data ?? []) as ClientRow[]);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const last = (id: string) => stats.find(x => x.site_id === id);
  const num = (v: string) => (v === '' ? null : Number(v));
  const label = (c?: { prenom: string; nom: string; entreprise: string | null } | null) => c ? (c.entreprise || `${c.prenom} ${c.nom}`) : '–';

  const addSite = async () => {
    if (!f.client_id || !f.nom.trim() || !f.url.trim()) return;
    const { error: e } = await supabase.from('client_sites').insert({ client_id: f.client_id, nom: f.nom.trim(), url: f.url.trim(), cms: f.cms || null, hebergeur: f.hebergeur || null, statut: f.statut });
    if (e) { setError(e.message); return; }
    setF({ client_id: '', nom: '', url: '', cms: '', hebergeur: '', statut: 'en_ligne' }); setMode('none'); void load();
  };
  const addStats = async () => {
    if (!g.site_id) return;
    const { error: e } = await supabase.from('client_site_stats').upsert({ site_id: g.site_id, date: g.date, visiteurs: num(g.visiteurs), leads: num(g.leads), score_mobile: num(g.score_mobile), score_desktop: num(g.score_desktop) }, { onConflict: 'site_id,date' });
    if (e) { setError(e.message); return; }
    setG({ ...g, visiteurs: '', leads: '', score_mobile: '', score_desktop: '' }); setMode('none'); void load();
  };

  const enLigne = sites.filter(s => s.statut === 'en_ligne').length;
  const visiteurs = sites.reduce((t, s) => t + (last(s.id)?.visiteurs ?? 0), 0);

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Sites clients" subtitle="Le parc de sites que vous gérez : statut, performance et fréquentation."
        actions={<><button className={btnGhost} onClick={() => setMode(mode === 'stats' ? 'none' : 'stats')} disabled={!sites.length}>Saisir des stats</button><button className={btn} onClick={() => setMode(mode === 'site' ? 'none' : 'site')}><Plus className="h-4 w-4" />Site</button></>} />
      {error && <p className="mb-4 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label="Sites suivis" value={sites.length} /><Stat label="En ligne" value={enLigne} /><Stat label="Visiteurs (dernier relevé)" value={nf(visiteurs)} />
      </div>
      {mode === 'site' && (
        <div className="mb-5 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3">
          <Field label="Client"><Select value={f.client_id} onChange={e => setF({ ...f, client_id: e.target.value })}><option value="">Choisir…</option>{clients.map(c => <option key={c.id} value={c.id}>{c.entreprise || `${c.prenom} ${c.nom}`}</option>)}</Select></Field>
          <Field label="Nom du site"><TextInput value={f.nom} onChange={e => setF({ ...f, nom: e.target.value })} /></Field>
          <Field label="URL"><TextInput value={f.url} onChange={e => setF({ ...f, url: e.target.value })} placeholder="https://" /></Field>
          <Field label="CMS"><TextInput value={f.cms} onChange={e => setF({ ...f, cms: e.target.value })} placeholder="WordPress, Shopify…" /></Field>
          <Field label="Hébergeur"><TextInput value={f.hebergeur} onChange={e => setF({ ...f, hebergeur: e.target.value })} /></Field>
          <Field label="Statut"><Select value={f.statut} onChange={e => setF({ ...f, statut: e.target.value })}>{Object.entries(STATUTS).map(([k, [v]]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
          <div className="flex gap-2 sm:col-span-3"><button className={btn} onClick={() => void addSite()}>Ajouter</button><button className={btnGhost} onClick={() => setMode('none')}>Annuler</button></div>
        </div>
      )}
      {mode === 'stats' && (
        <div className="mb-5 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3 lg:grid-cols-6">
          <div className="sm:col-span-2"><Field label="Site"><Select value={g.site_id} onChange={e => setG({ ...g, site_id: e.target.value })}><option value="">Choisir…</option>{sites.map(s => <option key={s.id} value={s.id}>{s.nom}</option>)}</Select></Field></div>
          <Field label="Date"><TextInput type="date" value={g.date} onChange={e => setG({ ...g, date: e.target.value })} /></Field>
          <Field label="Visiteurs"><TextInput type="number" min={0} value={g.visiteurs} onChange={e => setG({ ...g, visiteurs: e.target.value })} /></Field>
          <Field label="Prospects générés"><TextInput type="number" min={0} value={g.leads} onChange={e => setG({ ...g, leads: e.target.value })} /></Field>
          <Field label="PageSpeed mobile"><TextInput type="number" min={0} max={100} value={g.score_mobile} onChange={e => setG({ ...g, score_mobile: e.target.value })} /></Field>
          <Field label="PageSpeed desktop"><TextInput type="number" min={0} max={100} value={g.score_desktop} onChange={e => setG({ ...g, score_desktop: e.target.value })} /></Field>
          <div className="flex gap-2 sm:col-span-3 lg:col-span-6"><button className={btn} onClick={() => void addStats()}>Enregistrer</button><button className={btnGhost} onClick={() => setMode('none')}>Annuler</button></div>
        </div>
      )}
      <Panel>
        {sites.length === 0 ? <Empty>Aucun site pour l'instant. Ajoutez le premier site d'un client.</Empty> : (
          <div className="overflow-x-auto"><table className="min-w-full divide-y divide-slate-100">
            <thead className="bg-slate-50"><tr><Th>Site</Th><Th>Client</Th><Th>Statut</Th><Th right>Visiteurs</Th><Th right>Prospects</Th><Th>Mobile</Th><Th>Desktop</Th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {sites.map(s => { const l = last(s.id); const [lab, tone] = STATUTS[s.statut] ?? [s.statut, 'gray' as const]; return (
                <tr key={s.id}>
                  <Td>{s.nom}<a href={s.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-xs text-slate-400 hover:text-slate-700">{s.url.replace(/^https?:\/\//, '')}<ExternalLink className="h-3 w-3" /></a></Td>
                  <Td muted>{label(s.clients)}</Td><Td><Pill tone={tone}>{lab}</Pill></Td>
                  <Td right>{l?.visiteurs != null ? nf(l.visiteurs) : '–'}</Td><Td right>{l?.leads ?? '–'}</Td><Td>{score(l?.score_mobile ?? null)}</Td><Td>{score(l?.score_desktop ?? null)}</Td>
                </tr>); })}
            </tbody>
          </table></div>
        )}
      </Panel>
    </div>
  );
}
