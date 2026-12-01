import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { supabase } from '../lib/supabase';
import PageHeader from '../ui/PageHeader';
import AdsPilot from './AdsPilot';
import { Stat, Panel, Empty, btn, btnGhost, Field, TextInput, Select, Th, Td, euros, nf, pct, today } from './kit';

type Campaign = { id: string; plateforme: string; nom: string; statut: string; budget_mensuel: number; objectif: string | null };
type Stat_ = { campaign_id: string; date: string; impressions: number; clics: number; cout: number; conversions: number };
const PLATEFORMES: Record<string, string> = { google_ads: 'Google Ads', chatgpt_ads: 'ChatGPT Ads', meta_ads: 'Meta Ads', autre: 'Autre' };

export default function Publicite() {
  const [tab, setTab] = useState<'chatgpt_ads' | 'google_ads' | 'manuel'>('chatgpt_ads');
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [stats, setStats] = useState<Stat_[]>([]);
  const [filter, setFilter] = useState('all');
  const [mode, setMode] = useState<'none' | 'campaign' | 'stats'>('none');
  const [error, setError] = useState('');
  const [c, setC] = useState({ plateforme: 'google_ads', nom: '', budget: '', objectif: '' });
  const [s, setS] = useState({ campaign_id: '', date: today(), impressions: '', clics: '', cout: '', conversions: '' });

  const load = useCallback(async () => {
    const [a, b] = await Promise.all([
      supabase.from('ad_campaigns').select('*').order('created_at', { ascending: false }),
      supabase.from('ad_stats').select('*').order('date', { ascending: false }).limit(2000),
    ]);
    if (a.error || b.error) { setError((a.error ?? b.error)!.message); return; }
    setCampaigns((a.data ?? []) as Campaign[]); setStats((b.data ?? []) as Stat_[]);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const visible = campaigns.filter(x => filter === 'all' || x.plateforme === filter);
  const ids = new Set(visible.map(x => x.id));
  const tot = useMemo(() => stats.filter(x => ids.has(x.campaign_id)).reduce((t, x) => ({ imp: t.imp + x.impressions, clics: t.clics + x.clics, cout: t.cout + x.cout, conv: t.conv + x.conversions }), { imp: 0, clics: 0, cout: 0, conv: 0 }), [stats, visible]); // eslint-disable-line react-hooks/exhaustive-deps
  const byCampaign = (id: string) => stats.filter(x => x.campaign_id === id).reduce((t, x) => ({ clics: t.clics + x.clics, cout: t.cout + x.cout, conv: t.conv + x.conversions }), { clics: 0, cout: 0, conv: 0 });

  const addCampaign = async () => {
    if (!c.nom.trim()) return;
    const { error: e } = await supabase.from('ad_campaigns').insert({ plateforme: c.plateforme, nom: c.nom.trim(), budget_mensuel: Math.round(Number(c.budget || 0) * 100), objectif: c.objectif || null });
    if (e) { setError(e.message); return; }
    setC({ plateforme: 'google_ads', nom: '', budget: '', objectif: '' }); setMode('none'); void load();
  };
  const addStats = async () => {
    if (!s.campaign_id) return;
    const { error: e } = await supabase.from('ad_stats').upsert({ campaign_id: s.campaign_id, date: s.date, impressions: Number(s.impressions || 0), clics: Number(s.clics || 0), cout: Math.round(Number(s.cout || 0) * 100), conversions: Number(s.conversions || 0) }, { onConflict: 'campaign_id,date' });
    if (e) { setError(e.message); return; }
    setS({ ...s, impressions: '', clics: '', cout: '', conversions: '' }); setMode('none'); void load();
  };
  const setStatut = async (id: string, statut: string) => { await supabase.from('ad_campaigns').update({ statut }).eq('id', id); void load(); };

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Publicité" subtitle="Pilotage de ChatGPT Ads et Google Ads : dépenses, clics et CPC jour par jour et heure par heure."
        actions={tab !== 'manuel' ? undefined : <><button className={btnGhost} onClick={() => setMode(mode === 'stats' ? 'none' : 'stats')} disabled={!campaigns.length}>Saisir des résultats</button><button className={btn} onClick={() => setMode(mode === 'campaign' ? 'none' : 'campaign')}><Plus className="h-4 w-4" />Campagne</button></>} />
      <div className="mb-5 inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-sm">
        {([['chatgpt_ads', 'ChatGPT Ads'], ['google_ads', 'Google Ads'], ['manuel', 'Saisie manuelle']] as const).map(([id, label]) => <button key={id} onClick={() => setTab(id)} className={`rounded-md px-3.5 py-1.5 font-medium ${tab === id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900'}`}>{label}</button>)}
      </div>
      {tab !== 'manuel' ? <AdsPilot key={tab} platform={tab} /> : <>
      {error && <p className="mb-4 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}
      <div className="mb-5 flex flex-wrap gap-1.5">
        {[['all', 'Toutes'], ...Object.entries(PLATEFORMES)].map(([k, v]) => (
          <button key={k} onClick={() => setFilter(k)} className={`rounded-full border px-3 py-1 text-[13px] ${filter === k ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>{v}</button>
        ))}
      </div>
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Dépenses" value={euros(tot.cout)} />
        <Stat label="Clics" value={nf(tot.clics)} hint={tot.imp ? `CTR ${pct((tot.clics / tot.imp) * 100)}` : undefined} />
        <Stat label="Conversions" value={nf(tot.conv)} />
        <Stat label="Coût / clic" value={tot.clics ? euros(tot.cout / tot.clics) : '–'} />
        <Stat label="Coût / conversion" value={tot.conv ? euros(tot.cout / tot.conv) : '–'} />
      </div>
      {mode === 'campaign' && (
        <div className="mb-5 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-4">
          <Field label="Plateforme"><Select value={c.plateforme} onChange={e => setC({ ...c, plateforme: e.target.value })}>{Object.entries(PLATEFORMES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
          <div className="sm:col-span-2"><Field label="Nom"><TextInput value={c.nom} onChange={e => setC({ ...c, nom: e.target.value })} placeholder="Recherche – création de site" /></Field></div>
          <Field label="Budget mensuel (€)"><TextInput type="number" min={0} value={c.budget} onChange={e => setC({ ...c, budget: e.target.value })} /></Field>
          <div className="sm:col-span-4"><Field label="Objectif"><TextInput value={c.objectif} onChange={e => setC({ ...c, objectif: e.target.value })} placeholder="Prospects qualifiés, prise de rendez-vous…" /></Field></div>
          <div className="flex gap-2 sm:col-span-4"><button className={btn} onClick={() => void addCampaign()}>Créer</button><button className={btnGhost} onClick={() => setMode('none')}>Annuler</button></div>
        </div>
      )}
      {mode === 'stats' && (
        <div className="mb-5 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3 lg:grid-cols-6">
          <div className="sm:col-span-2"><Field label="Campagne"><Select value={s.campaign_id} onChange={e => setS({ ...s, campaign_id: e.target.value })}><option value="">Choisir…</option>{campaigns.map(x => <option key={x.id} value={x.id}>{PLATEFORMES[x.plateforme]} · {x.nom}</option>)}</Select></Field></div>
          <Field label="Date"><TextInput type="date" value={s.date} onChange={e => setS({ ...s, date: e.target.value })} /></Field>
          <Field label="Impressions"><TextInput type="number" min={0} value={s.impressions} onChange={e => setS({ ...s, impressions: e.target.value })} /></Field>
          <Field label="Clics"><TextInput type="number" min={0} value={s.clics} onChange={e => setS({ ...s, clics: e.target.value })} /></Field>
          <Field label="Coût (€)"><TextInput type="number" min={0} step="0.01" value={s.cout} onChange={e => setS({ ...s, cout: e.target.value })} /></Field>
          <Field label="Conversions"><TextInput type="number" min={0} value={s.conversions} onChange={e => setS({ ...s, conversions: e.target.value })} /></Field>
          <div className="flex gap-2 sm:col-span-3 lg:col-span-6"><button className={btn} onClick={() => void addStats()}>Enregistrer</button><button className={btnGhost} onClick={() => setMode('none')}>Annuler</button></div>
        </div>
      )}
      <Panel>
        {visible.length === 0 ? <Empty>Aucune campagne. Créez-en une pour suivre vos dépenses et vos conversions.</Empty> : (
          <div className="overflow-x-auto"><table className="min-w-full divide-y divide-slate-100">
            <thead className="bg-slate-50"><tr><Th>Campagne</Th><Th>Plateforme</Th><Th>Statut</Th><Th right>Budget / mois</Th><Th right>Dépensé</Th><Th right>Conv.</Th><Th right>Coût / conv.</Th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {visible.map(x => { const t = byCampaign(x.id); return (
                <tr key={x.id}>
                  <Td>{x.nom}{x.objectif && <span className="block text-xs text-slate-400">{x.objectif}</span>}</Td>
                  <Td muted>{PLATEFORMES[x.plateforme] ?? x.plateforme}</Td>
                  <Td><select value={x.statut} onChange={e => void setStatut(x.id, e.target.value)} className="rounded-md border-0 bg-transparent p-0 text-sm"><option value="brouillon">Brouillon</option><option value="active">Active</option><option value="pause">En pause</option><option value="terminee">Terminée</option></select></Td>
                  <Td right>{euros(x.budget_mensuel)}</Td><Td right>{euros(t.cout)}</Td><Td right>{nf(t.conv)}</Td><Td right>{t.conv ? euros(t.cout / t.conv) : '–'}</Td>
                </tr>); })}
            </tbody>
          </table></div>
        )}
      </Panel>
      </>}
    </div>
  );
}
