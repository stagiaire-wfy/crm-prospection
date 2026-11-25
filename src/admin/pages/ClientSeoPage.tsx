// @ts-nocheck -- code importé de Crm-wfy, typage à nettoyer progressivement
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowDownRight, ArrowLeft, ArrowUpRight, Minus } from 'lucide-react';
import { supabase } from '../lib/supabase';
import PageHeader from '../../ui/PageHeader';
import InfoTip from '../../ui/InfoTip';
import { SeriesChart } from '../../components/charts';
import { DeleteMetricButton } from '../components/DeleteMetricButton';
import { formatPrenom, formatNom } from '../utils/format';

type Row = { id: string; date: string; source: string; trafic_organique: number | null; impressions: number | null; clics: number | null; position_moyenne: number | null; pages_indexees: number | null; pages_non_indexees: number | null; backlinks: number | null; backlinks_internes: number | null; backlinks_externes: number | null; notes: string | null };

// goodWhenUp : pour la position, plus bas = mieux.
const METRICS: { key: keyof Row; label: string; info: string; color: string; goodWhenUp: boolean; dec?: boolean }[] = [
  { key: 'trafic_organique', label: 'Trafic organique', info: 'Visiteurs arrivés depuis les résultats de recherche.', color: '#3d55e0', goodWhenUp: true },
  { key: 'impressions', label: 'Impressions', info: 'Nombre de fois où le site est apparu dans les résultats de recherche.', color: '#8b5cf6', goodWhenUp: true },
  { key: 'clics', label: 'Clics', info: 'Clics depuis les résultats de recherche vers le site.', color: '#06b6d4', goodWhenUp: true },
  { key: 'position_moyenne', label: 'Position moyenne', info: 'Rang moyen dans Google (1 = première place). Plus bas = mieux.', color: '#f59e0b', goodWhenUp: false, dec: true },
  { key: 'pages_indexees', label: 'Pages indexées', info: 'Pages du site connues de Google.', color: '#10b981', goodWhenUp: true },
  { key: 'pages_non_indexees', label: 'Pages non indexées', info: 'Pages que Google n\'a pas retenues. À réduire.', color: '#ef4444', goodWhenUp: false },
  { key: 'backlinks', label: 'Backlinks', info: 'Liens d\'autres sites vers celui du client.', color: '#f97316', goodWhenUp: true },
];
type Mode = 'prev' | '1m' | '3m' | 'pick';
const MODES: { id: Mode; label: string }[] = [{ id: 'prev', label: 'Relevé précédent' }, { id: '1m', label: 'Il y a 1 mois' }, { id: '3m', label: 'Il y a 3 mois' }, { id: 'pick', label: 'Choisir un relevé' }];
const fmtN = (v: number | null, dec = false) => (v == null ? '–' : new Intl.NumberFormat('fr-FR', { maximumFractionDigits: dec ? 1 : 0 }).format(v));
const fmtD = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });

export const ClientSeoPage: React.FC = () => {
  const { clientId } = useParams<{ clientId: string }>();
  const navigate = useNavigate();
  const [client, setClient] = useState<{ prenom: string; nom: string; entreprise: string | null; url_site: string | null } | null>(null);
  const [rows, setRows] = useState<Row[]>([]); // du plus récent au plus ancien
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [current, setCurrent] = useState(0);            // index du relevé affiché (0 = le plus récent)
  const [mode, setMode] = useState<Mode>('prev');
  const [pickId, setPickId] = useState('');
  const [shown, setShown] = useState<string[]>(['trafic_organique', 'impressions', 'clics', 'position_moyenne']);
  const [range, setRange] = useState<number>(0);          // 0 = tout l'historique, sinon nombre de relevés

  const load = useCallback(async () => {
    const [c, s] = await Promise.all([
      supabase.from('clients').select('prenom, nom, entreprise, url_site').eq('id', clientId).maybeSingle(),
      supabase.from('seo_metrics').select('*').eq('client_id', clientId).order('date', { ascending: false }),
    ]);
    if (c.error || s.error) setError((c.error ?? s.error).message); else { setError(''); setClient(c.data); setRows(s.data ?? []); }
    setLoading(false);
  }, [clientId]);
  useEffect(() => { void load(); }, [load]);

  const cur = rows[current] ?? null;
  const base = useMemo<Row | null>(() => {
    if (!cur) return null;
    const older = rows.slice(current + 1);
    if (mode === 'prev') return older[0] ?? null;
    if (mode === 'pick') return rows.find(r => r.id === pickId) ?? null;
    const target = new Date(`${cur.date}T12:00:00`).getTime() - (mode === '1m' ? 30 : 90) * 864e5;
    return older.find(r => new Date(`${r.date}T12:00:00`).getTime() <= target) ?? null;
  }, [rows, current, mode, pickId, cur]);

  const history = useMemo(() => { const list = [...rows].reverse(); return range ? list.slice(-range) : list; }, [rows, range]);
  const toggle = (key: string) => setShown(s => (s.includes(key) ? s.filter(k => k !== key) : [...s, key]));
  const name = client ? `${formatPrenom(client.prenom)} ${formatNom(client.nom)}` : '';

  if (loading) return <div className="mx-auto max-w-6xl"><div className="h-64 animate-pulse rounded-xl bg-slate-50" /></div>;

  return (
    <div className="mx-auto max-w-6xl">
      <button onClick={() => navigate('/seo')} className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-900"><ArrowLeft className="h-4 w-4" />SEO</button>
      <PageHeader
        title={<span className="inline-flex items-center gap-2">SEO · {name || 'Client'}<InfoTip text="Évolution du référencement naturel de ce client. Comparez le dernier relevé au précédent, à celui d'il y a 1 ou 3 mois, ou à n'importe quel autre relevé." /></span>}
        subtitle={[client?.entreprise, client?.url_site?.replace(/^https?:\/\//, ''), `${rows.length} relevé${rows.length > 1 ? 's' : ''}`].filter(Boolean).join(' · ')}
        actions={<button onClick={() => navigate(`/clients/${clientId}`)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">Fiche client</button>}
      />
      {error && <p className="mb-4 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}

      {rows.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center"><p className="text-sm font-medium text-slate-700">Aucun relevé SEO pour ce client</p><p className="mt-1 text-sm text-slate-400">Ajoutez un relevé depuis l'onglet SEO de sa fiche pour suivre l'évolution.</p></div>
      ) : (
        <div className="space-y-5">
          {/* Choix de la comparaison */}
          <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center">
            <label className="flex items-center gap-2 text-sm text-slate-600">Relevé affiché
              <select value={current} onChange={e => { setCurrent(Number(e.target.value)); setMode('prev'); }} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-200">{rows.map((r, i) => <option key={r.id} value={i}>{fmtD(r.date)}{i === 0 ? ' (dernier)' : ''}</option>)}</select>
            </label>
            <div className="flex items-center gap-2 text-sm text-slate-600"><span>Comparé à</span>
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">{MODES.map(m => <button key={m.id} onClick={() => setMode(m.id)} className={`rounded-md px-3 py-1.5 text-[13px] font-medium ${mode === m.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900'}`}>{m.label}</button>)}</div>
            </div>
            {mode === 'pick' && <select value={pickId} onChange={e => setPickId(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-200"><option value="">Choisir…</option>{rows.slice(current + 1).map(r => <option key={r.id} value={r.id}>{fmtD(r.date)}</option>)}</select>}
            <p className="text-xs text-slate-400 lg:ml-auto">{base ? `${fmtD(cur.date)} comparé au ${fmtD(base.date)}` : 'Aucun relevé de comparaison disponible'}</p>
          </section>

          {/* Cartes avec évolution */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {METRICS.filter(m => cur[m.key] != null || base?.[m.key] != null).map(m => {
              const v = cur[m.key] as number | null, b = base?.[m.key] as number | null | undefined;
              const diff = v != null && b != null ? v - b : null;
              const pct = diff != null && b ? (diff / Math.abs(b)) * 100 : null;
              const good = diff == null || diff === 0 ? null : (diff > 0) === m.goodWhenUp;
              return (
                <button key={m.key} onClick={() => toggle(m.key)} className={`rounded-xl border bg-white p-4 text-left transition-colors ${shown.includes(m.key) ? 'border-slate-900' : 'border-slate-200 hover:border-slate-300'}`}>
                  <p className="flex items-center gap-1.5 text-xs text-slate-500"><span className="h-2 w-2 rounded-full" style={{ background: m.color }} />{m.label}</p>
                  <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{fmtN(v, m.dec)}</p>
                  <p className="mt-1.5 h-4 text-xs">{diff == null ? <span className="inline-flex items-center gap-1 text-slate-400"><Minus className="h-3 w-3" />Pas de comparaison</span> : diff === 0 ? <span className="text-slate-400">Stable</span> : <span className={`inline-flex items-center gap-0.5 font-medium ${good ? 'text-emerald-600' : 'text-red-600'}`}>{diff > 0 ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}{diff > 0 ? '+' : ''}{fmtN(diff, m.dec)}{pct != null && <span className="ml-1 font-normal text-slate-400">({pct > 0 ? '+' : ''}{pct.toLocaleString('fr-FR', { maximumFractionDigits: 0 })} %)</span>}</span>}</p>
                </button>
              );
            })}
          </div>
          <p className="-mt-2 text-xs text-slate-400">Cliquez sur une carte pour afficher ou masquer sa courbe.</p>

          {/* Courbes d'évolution */}
          <div className="flex items-center justify-between"><h2 className="text-sm font-semibold text-slate-900">Évolution</h2>
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[13px]">{[[0, 'Tout'], [12, '12 derniers'], [6, '6 derniers']].map(([v, l]) => <button key={v} onClick={() => setRange(v as number)} className={`rounded-md px-3 py-1 font-medium ${range === v ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900'}`}>{l}</button>)}</div></div>
          <div className="grid gap-4 lg:grid-cols-2">
            {METRICS.filter(m => shown.includes(m.key) && rows.some(r => r[m.key] != null)).map(m => (
              <section key={m.key} className="rounded-xl border border-slate-200 bg-white p-5">
                <h3 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-slate-900">{m.label}<InfoTip text={m.info} /></h3>
                <SeriesChart kind="line" fmt={m.dec ? 'dec' : 'int'} series={[{ label: m.label, color: m.color, points: history.map(r => ({ x: new Date(`${r.date}T12:00:00`).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }), y: r[m.key] as number | null })) }]} />
              </section>
            ))}
          </div>

          {/* Historique */}
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <h2 className="border-b border-slate-200 px-5 py-3 text-sm font-semibold text-slate-900">Historique des relevés</h2>
            <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-slate-50"><tr>{['Date', 'Source', 'Trafic', 'Impressions', 'Clics', 'Position', 'Pages indexées', 'Backlinks', ''].map(h => <th key={h} className="px-4 py-2.5 text-xs font-medium text-slate-500">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-slate-100">{rows.map((r, i) => (
                <tr key={r.id} onClick={() => { setCurrent(i); setMode('prev'); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className={`cursor-pointer hover:bg-slate-50 ${i === current ? 'bg-slate-50' : ''}`}>
                  <td className="px-4 py-2.5 font-medium text-slate-900">{fmtD(r.date)}{i === current && <span className="ml-2 rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-medium text-white">affiché</span>}{base?.id === r.id && <span className="ml-2 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">référence</span>}</td>
                  <td className="px-4 py-2.5 text-slate-500">{r.source}</td><td className="px-4 py-2.5 tabular-nums">{fmtN(r.trafic_organique)}</td><td className="px-4 py-2.5 tabular-nums">{fmtN(r.impressions)}</td><td className="px-4 py-2.5 tabular-nums">{fmtN(r.clics)}</td><td className="px-4 py-2.5 tabular-nums">{fmtN(r.position_moyenne, true)}</td><td className="px-4 py-2.5 tabular-nums">{fmtN(r.pages_indexees)}</td><td className="px-4 py-2.5 tabular-nums">{fmtN(r.backlinks)}</td>
                  <td className="px-2 text-right" onClick={e => e.stopPropagation()}><DeleteMetricButton table="seo_metrics" id={r.id} label={`SEO du ${fmtD(r.date)}`} onDeleted={() => { setCurrent(0); void load(); }} /></td>
                </tr>
              ))}</tbody>
            </table></div>
          </section>
        </div>
      )}
    </div>
  );
};
