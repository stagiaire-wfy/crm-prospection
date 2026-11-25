import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, SlidersHorizontal, X } from 'lucide-react';
import PageHeader from '../ui/PageHeader';
import InfoTip from '../ui/InfoTip';
import KpiCard from '../components/KpiCard';
import { Donut, SeriesChart } from '../components/charts';
import { CHARTS, type ChartDef } from '../lib/charts';
import { DOMAINS, KPIS, PRESETS, fetchKpiData as fetchData, type Data, type Domain, type Kpi, type Win } from '../lib/kpis';

type Period = 7 | 30 | 90 | 365;
const PERIODS: { id: Period; label: string }[] = [{ id: 7, label: '7 jours' }, { id: 30, label: '30 jours' }, { id: 90, label: '90 jours' }, { id: 365, label: '12 mois' }];
const DEFAULT_IDS = ['p_echanges', 'p_taux_reponse', 'p_convertis', 'p_taches_retard', 'c_mrr', 'c_ca', 'c_retard_montant', 'g_part_inbound'];
const DAY = 864e5;

export default function Rapport({ isAdmin, profileId }: { isAdmin: boolean; profileId?: string }) {
  const storeKey = `crm-kpis-v1:${profileId || 'default'}`;
  const available = useMemo(() => KPIS.filter(k => isAdmin || !k.adminOnly), [isAdmin]);
  const [period, setPeriod] = useState<Period>(30);
  const [domain, setDomain] = useState<Domain | 'all'>('all');
  const [selected, setSelected] = useState<string[]>(() => { try { const s = JSON.parse(localStorage.getItem(storeKey) || 'null') as string[] | null; if (s?.length) return s; } catch { /* valeurs par défaut */ } return DEFAULT_IDS; });
  const chartKey = `crm-charts-v1:${profileId || 'default'}`;
  const [charts, setCharts] = useState<string[]>(() => { try { const c = JSON.parse(localStorage.getItem(chartKey) || 'null') as string[] | null; if (c) return c; } catch { /* défaut */ } return ['ch_activite', 'ch_canaux', 'ch_ca', 'ch_origine']; });
  useEffect(() => { localStorage.setItem(chartKey, JSON.stringify(charts)); }, [charts, chartKey]);
  const availableCharts = useMemo(() => CHARTS.filter(c => isAdmin || !c.adminOnly), [isAdmin]);
  const toggleChart = (id: string) => setCharts(c => (c.includes(id) ? c.filter(x => x !== id) : [...c, id]));
  const [panel, setPanel] = useState(false);
  const [data, setData] = useState<Data | null>(null);

  const load = useCallback(async () => { setData(null); setData(await fetchData(Date.now() - 2 * period * DAY)); }, [period]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { localStorage.setItem(storeKey, JSON.stringify(selected)); }, [selected, storeKey]);

  const now = Date.now();
  const cur: Win = { from: now - period * DAY, to: now + DAY };
  const prev: Win = { from: now - 2 * period * DAY, to: now - period * DAY };
  const toggle = (id: string) => setSelected(s => (s.includes(id) ? s.filter(x => x !== id) : [...s, id]));
  const visible = available.filter(k => selected.includes(k.id) && (domain === 'all' || k.domain === domain));
  const domains = (Object.keys(DOMAINS) as Domain[]).filter(d => available.some(k => k.domain === d));

  const card = (k: Kpi) => <KpiCard key={k.id} k={k} data={data} cur={cur} prev={prev} />;

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title={<span className="inline-flex items-center gap-2">Rapports & KPI<InfoTip text="Choisissez les indicateurs qui comptent pour vous. Chaque chiffre est comparé à la période précédente de même durée. Votre sélection est mémorisée." /></span>}
        subtitle={`${visible.length} indicateur${visible.length > 1 ? 's' : ''} affiché${visible.length > 1 ? 's' : ''} sur ${available.length} disponibles.`}
        actions={<>
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-sm">{PERIODS.map(p => <button key={p.id} onClick={() => setPeriod(p.id)} className={`rounded-md px-3 py-1.5 font-medium ${period === p.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900'}`}>{p.label}</button>)}</div>
          <button onClick={() => setPanel(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800"><SlidersHorizontal className="h-4 w-4" />Personnaliser</button>
        </>}
      />

      <div className="mb-4 flex flex-wrap gap-1.5">
        {([['all', 'Tous'], ...domains.map(d => [d, DOMAINS[d].label])] as [string, string][]).map(([id, label]) => (
          <button key={id} onClick={() => setDomain(id as Domain | 'all')} className={`rounded-full border px-3 py-1 text-[13px] ${domain === id ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>{label}</button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center"><SlidersHorizontal className="mx-auto mb-3 h-6 w-6 text-slate-300" /><p className="text-sm font-medium text-slate-700">Aucun indicateur sélectionné</p><p className="mt-1 text-sm text-slate-400">Cliquez sur « Personnaliser » pour choisir ce que vous voulez suivre.</p></div>
      ) : <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{visible.map(card)}</div>}

      {(() => {
        const list = availableCharts.filter(c => charts.includes(c.id) && (domain === 'all' || c.domain === domain));
        if (!list.length) return null;
        const chartCard = (c: ChartDef) => {
          const blocked = !data || (c.needs ?? []).some(n => data.missing.has(n));
          return (
            <section key={c.id} className={`rounded-xl border border-slate-200 bg-white p-5 ${c.kind === 'donut' ? '' : 'lg:col-span-2'}`}>
              <div className="mb-3 flex items-start justify-between gap-2"><h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">{c.label}<InfoTip text={c.info} /></h3><span className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium ${DOMAINS[c.domain].chip}`}>{DOMAINS[c.domain].label}</span></div>
              {!data ? <div className="h-40 animate-pulse rounded bg-slate-50" /> : blocked ? <p className="py-10 text-center text-sm text-slate-400">Données non disponibles</p>
                : c.kind === 'donut' ? <Donut slices={c.slices!(data, cur)} /> : <SeriesChart series={c.series!(data, cur)} kind={c.kind as 'line' | 'bar'} fmt={c.fmt} />}
            </section>
          );
        };
        return <div className="mt-6"><h2 className="mb-3 text-sm font-semibold text-slate-900">Graphiques</h2><div className="grid gap-4 lg:grid-cols-2">{list.map(chartCard)}</div></div>;
      })()}

      {panel && (
        <div className="fixed inset-0 z-[1200] flex justify-end bg-black/30" onClick={() => setPanel(false)}>
          <aside onClick={e => e.stopPropagation()} className="flex h-full w-full max-w-md flex-col bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4"><div><h2 className="text-sm font-semibold text-slate-900">Choisir mes indicateurs</h2><p className="text-xs text-slate-400">{selected.filter(id => available.some(k => k.id === id)).length} sélectionné(s)</p></div><button aria-label="Fermer" onClick={() => setPanel(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button></div>
            <div className="flex flex-wrap gap-1.5 border-b border-slate-200 px-5 py-3">
              <span className="mr-1 self-center text-xs text-slate-400">Modèles :</span>
              {PRESETS.map(p => <button key={p.id} onClick={() => setSelected(p.ids.filter(id => available.some(k => k.id === id)))} className="rounded-full border border-slate-200 px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-50">{p.label}</button>)}
              <button onClick={() => setSelected([])} className="rounded-full px-2.5 py-1 text-xs text-slate-400 hover:text-slate-900">Tout décocher</button>
            </div>
            <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
              <section>
                <h3 className="mb-1.5 text-xs font-medium text-slate-500">Graphiques (courbes, barres, camemberts)</h3>
                <ul className="space-y-0.5">{availableCharts.map(c => {
                  const on = charts.includes(c.id);
                  return <li key={c.id}><button onClick={() => toggleChart(c.id)} className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-slate-50"><span className={`flex h-4 w-4 flex-shrink-0 items-center justify-center rounded border ${on ? 'border-slate-900 bg-slate-900' : 'border-slate-300'}`}>{on && <Check className="h-3 w-3 text-white" />}</span><span className="min-w-0 flex-1"><span className="block text-sm text-slate-900">{c.label}</span><span className="block truncate text-xs text-slate-400">{c.kind === 'donut' ? 'Camembert' : c.kind === 'bar' ? 'Barres' : 'Courbe'} · {c.info}</span></span></button></li>;
                })}</ul>
              </section>
              {domains.map(d => (
                <section key={d}>
                  <h3 className="mb-1.5 text-xs font-medium text-slate-500">{DOMAINS[d].label}</h3>
                  <ul className="space-y-0.5">{available.filter(k => k.domain === d).map(k => {
                    const on = selected.includes(k.id);
                    return <li key={k.id}><button onClick={() => toggle(k.id)} className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-slate-50"><span className={`flex h-4 w-4 flex-shrink-0 items-center justify-center rounded border ${on ? 'border-slate-900 bg-slate-900' : 'border-slate-300'}`}>{on && <Check className="h-3 w-3 text-white" />}</span><span className="min-w-0 flex-1"><span className="block text-sm text-slate-900">{k.label}</span><span className="block truncate text-xs text-slate-400">{k.info}</span></span></button></li>;
                  })}</ul>
                </section>
              ))}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
