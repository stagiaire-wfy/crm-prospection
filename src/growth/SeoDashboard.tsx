import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Link2, Loader2, RefreshCw } from 'lucide-react';
import { useBrand } from '../contexts/BrandContext';
import { downloadXlsx, Sheet } from '../lib/xlsx';
import { btn, btnGhost, Empty, Panel, Select, TextInput, Th, Td, nf } from './kit';
import TrendChart, { Point } from './TrendChart';
import { Snapshot, callFunction, dayLabel, listSnapshots, loadSheets, periodDays, sheetNamed, when } from './seoData';

const TILES: { key: string; label: string; suffix?: string; lowerIsBetter?: boolean }[] = [
  { key: 'clicks', label: 'Clics Google' }, { key: 'impressions', label: 'Impressions' }, { key: 'ctr', label: 'CTR', suffix: ' %' },
  { key: 'position', label: 'Position moyenne', lowerIsBetter: true }, { key: 'sessions', label: 'Sessions' }, { key: 'totalUsers', label: 'Utilisateurs' },
  { key: 'screenPageViews', label: 'Pages vues' }, { key: 'keyEvents', label: 'Événements clés' },
];
const DETAILS = ['GSC pages', 'GA4 canaux', 'GA4 sources', 'GA4 pages', "GA4 pages d'entrée", 'GSC pays', 'GSC appareils', 'GA4 événements'];
const number = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 2 });

function Delta({ now, before, lowerIsBetter }: { now?: number; before?: number; lowerIsBetter?: boolean }) {
  if (now == null || before == null) return null;
  const diff = now - before;
  if (Math.abs(diff) < 0.05) return <span className="text-xs text-slate-400">stable</span>;
  const good = lowerIsBetter ? diff < 0 : diff > 0;
  // Pour un classement, la flèche montre le sens du progrès (▲ = mieux placé), pas celui du nombre.
  const up = lowerIsBetter ? good : diff > 0;
  return <span className={`text-xs font-medium ${good ? 'text-emerald-700' : 'text-red-700'}`}>{up ? '▲' : '▼'} {number(Math.abs(Math.round(diff * 10) / 10))}</span>;
}

// Suivi SEO de webfityou.com : chaque tirage est conservé et comparable.
export default function SeoDashboard() {
  const { brand } = useBrand();
  const [connected, setConnected] = useState<boolean | null>(null);
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [currentId, setCurrentId] = useState('');
  const [compareId, setCompareId] = useState('');
  const [sheets, setSheets] = useState<Record<string, Sheet[]>>({});
  const [days, setDays] = useState('28');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [search, setSearch] = useState('');
  const [band, setBand] = useState('all');
  const [keyword, setKeyword] = useState('');
  const [detail, setDetail] = useState(DETAILS[0]);

  const check = useCallback(async () => {
    const r = await callFunction<{ connected: boolean }>('google-seo', { action: 'status' });
    if (r.error) { setMessage(r.error); return; }
    setConnected(r.connected);
  }, []);
  const refresh = useCallback(async (select?: string) => {
    const r = await listSnapshots('google_seo');
    if (r.error) { setMessage(r.error); return; }
    setSnapshots(r.snapshots);
    const current = select ?? r.snapshots[0]?.id ?? '';
    setCurrentId(current);
    // Par défaut : le tirage précédent de même durée, sinon simplement le précédent.
    const index = r.snapshots.findIndex(s => s.id === current);
    const older = r.snapshots.slice(index + 1);
    setCompareId((older.find(s => periodDays(s) === periodDays(r.snapshots[index])) ?? older[0])?.id ?? '');
  }, []);

  useEffect(() => { if (brand.code === 'webfityou') { void check(); void refresh(); } }, [brand.code, check, refresh]);
  useEffect(() => {
    if (brand.code !== 'webfityou' || connected) return;
    window.addEventListener('focus', check);
    return () => window.removeEventListener('focus', check);
  }, [brand.code, connected, check]);
  useEffect(() => {
    // Le détail d'un mot clé demande les derniers tirages ; sinon seuls les deux affichés.
    const wanted = [currentId, compareId, ...(keyword ? snapshots.slice(0, 12).map(s => s.id) : [])].filter(id => id && !sheets[id]);
    if (!wanted.length) return;
    void Promise.all([...new Set(wanted)].map(async id => [id, await loadSheets(id)] as const)).then(rows => setSheets(s => ({ ...s, ...Object.fromEntries(rows) })));
  }, [currentId, compareId, keyword, snapshots, sheets]);

  const current = snapshots.find(s => s.id === currentId);
  const compare = snapshots.find(s => s.id === compareId);
  const data = sheets[currentId];
  const before = sheets[compareId];

  const daily = (sheet: string, column: number): Point[] => {
    const rows = sheetNamed(data, sheet)?.rows ?? [];
    return rows.filter(r => current?.period_start && String(r[0]) >= current.period_start).map(r => ({ label: dayLabel(String(r[0])), value: Number(r[column]) }));
  };
  const history = (key: string): Point[] => [...snapshots].reverse().filter(s => !current || periodDays(s) === periodDays(current)).map(s => ({ label: new Date(s.pulled_at).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }), value: s.totals[key] ?? null }));

  const queries = useMemo(() => {
    const previous = new Map((sheetNamed(before, 'GSC requêtes')?.rows ?? []).map(r => [String(r[0]), r]));
    return (sheetNamed(data, 'GSC requêtes')?.rows ?? []).map(r => ({
      query: String(r[0]), clicks: Number(r[1]), impressions: Number(r[2]), ctr: Number(r[3]), position: Number(r[4]),
      before: previous.has(String(r[0])) ? Number(previous.get(String(r[0]))![4]) : null,
    })).sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions);
  }, [data, before]);
  const inBand = (p: number, b: string) => b === 'all' || (b === 'top3' ? p <= 3 : b === 'top10' ? p <= 10 : b === 'page2' ? p > 10 && p <= 20 : p > 20);
  const visible = queries.filter(q => inBand(q.position, band) && q.query.toLowerCase().includes(search.trim().toLowerCase()));

  const keywordHistory: Point[] = keyword ? [...snapshots].slice(0, 12).reverse().map(s => {
    const row = sheetNamed(sheets[s.id], 'GSC requêtes')?.rows.find(r => r[0] === keyword);
    return { label: new Date(s.pulled_at).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }), value: row ? Number(row[4]) : null };
  }) : [];

  if (brand.code !== 'webfityou') return <Panel><Empty>Les données SEO sont disponibles dans l'espace WebFitYou.</Empty></Panel>;

  const connect = async () => {
    const tab = window.open('', '_blank'); // ouvert au clic, sinon le navigateur le bloque
    if (tab) tab.opener = null;
    const r = await callFunction<{ url: string }>('google-seo', { action: 'connect' });
    if (r.error) { tab?.close(); setMessage(r.error); return; }
    if (tab) tab.location.href = r.url; else window.location.href = r.url;
  };
  const pull = async () => {
    setBusy(true); setMessage('');
    const r = await callFunction<{ id: string | null; errors: string[]; sheets: Sheet[] }>('google-seo', { action: 'export', days: Number(days) });
    setBusy(false);
    if (r.error) { setMessage(r.error); void check(); return; }
    if (r.errors.length) setMessage(r.errors.join(' · '));
    if (r.id) { setSheets(s => ({ ...s, [r.id!]: r.sheets })); await refresh(r.id); }
  };
  const excel = () => {
    if (!current || !data) return;
    const summary: Sheet = { name: 'Résumé', columns: ['Information', 'Valeur'], rows: [['Tirage du', when(current.pulled_at)], ['Du', current.period_start ?? ''], ['Au', current.period_end ?? ''], ...TILES.map(t => [t.label, current.totals[t.key] ?? ''] as (string | number)[])] };
    downloadXlsx([summary, ...data], `seo-webfityou-${current.pulled_at.slice(0, 10)}.xlsx`);
  };

  const detailSheet = sheetNamed(data, detail);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-4">
        <div className="mr-auto"><h2 className="text-sm font-semibold text-slate-900">Search Console et Analytics</h2><p className="text-xs text-slate-500">Chaque tirage est enregistré avec sa date.</p></div>
        {connected ? <>
          <Select value={days} onChange={e => setDays(e.target.value)} aria-label="Période du tirage" className="!w-44"><option value="7">7 derniers jours</option><option value="28">28 derniers jours</option><option value="90">3 derniers mois</option><option value="365">12 derniers mois</option><option value="487">16 mois (maximum)</option></Select>
          <button type="button" onClick={() => void pull()} disabled={busy} className={btn}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}{busy ? 'Tirage en cours…' : 'Nouveau tirage'}</button>
          <button type="button" onClick={excel} disabled={!data?.length} className={btnGhost}><Download className="h-4 w-4" />Excel</button>
          <button type="button" onClick={() => void connect()} className={btnGhost}>Reconnecter</button>
        </> : connected === false ? <button type="button" onClick={() => void connect()} className={btn}><Link2 className="h-4 w-4" />Connecter Google</button> : null}
      </div>
      {message && <p role="status" className="rounded-lg bg-amber-50 px-4 py-2 text-sm text-amber-800">{message}</p>}

      {!current ? <Panel><Empty>Aucun tirage enregistré pour l'instant.</Empty></Panel> : <>
        <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
          Tirage du
          <Select value={currentId} onChange={e => setCurrentId(e.target.value)} aria-label="Tirage affiché" className="!w-72">{snapshots.map(s => <option key={s.id} value={s.id}>{when(s.pulled_at)} · {periodDays(s)} j</option>)}</Select>
          comparé à
          <Select value={compareId} onChange={e => setCompareId(e.target.value)} aria-label="Tirage de comparaison" className="!w-72"><option value="">Aucun</option>{snapshots.filter(s => s.id !== currentId).map(s => <option key={s.id} value={s.id}>{when(s.pulled_at)} · {periodDays(s)} j</option>)}</Select>
          {compare && periodDays(compare) !== periodDays(current) && <span className="text-xs text-amber-700">Durées différentes : les totaux ne sont pas comparables.</span>}
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {TILES.map(t => (
            <div key={t.key} className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">{t.label}</p>
              <p className="mt-2 flex items-baseline gap-2"><span className="text-2xl font-semibold tracking-tight text-slate-900">{current.totals[t.key] == null ? '–' : number(current.totals[t.key])}{t.suffix}</span><Delta now={current.totals[t.key]} before={compare?.totals[t.key]} lowerIsBetter={t.lowerIsBetter} /></p>
            </div>
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <TrendChart title="Clics par jour" points={daily('GSC par jour', 1)} />
          <TrendChart title="Impressions par jour" points={daily('GSC par jour', 2)} />
          <TrendChart title="Position moyenne par jour (en haut = mieux)" points={daily('GSC par jour', 4)} invert />
          <TrendChart title="Sessions par jour" points={daily('GA4 par jour', 1)} />
          <TrendChart title="Clics, d'un tirage à l'autre" points={history('clicks')} />
          <TrendChart title="Position moyenne, d'un tirage à l'autre" points={history('position')} invert />
        </div>

        <Panel title={`Positions sur les requêtes (${visible.length})`} action={<div className="flex gap-2">
          <Select value={band} onChange={e => setBand(e.target.value)} aria-label="Tranche de position" className="!w-40 !py-1"><option value="all">Toutes positions</option><option value="top3">Top 3</option><option value="top10">Page 1 (top 10)</option><option value="page2">Page 2 (11-20)</option><option value="far">Au-delà de 20</option></Select>
          <TextInput value={search} onChange={e => setSearch(e.target.value)} placeholder="Mot clé…" aria-label="Rechercher un mot clé" className="!w-48 !py-1" />
        </div>}>
          <p className="border-b border-slate-100 px-5 py-2 text-xs text-slate-500">
            {(['top3', 'top10', 'page2', 'far'] as const).map(b => `${{ top3: 'Top 3', top10: 'Page 1', page2: 'Page 2', far: 'Au-delà de 20' }[b]} : ${queries.filter(q => inBand(q.position, b)).length}`).join(' · ')}. Cliquez sur une requête pour voir sa courbe.
          </p>
          {keyword && <div className="p-4"><TrendChart title={`Position de « ${keyword} » à chaque tirage`} points={keywordHistory} invert /></div>}
          {visible.length === 0 ? <Empty>Aucune requête.</Empty> : (
            <div className="max-h-[32rem] overflow-auto"><table className="min-w-full divide-y divide-slate-100">
              <thead className="sticky top-0 bg-slate-50"><tr><Th>Requête</Th><Th right>Position</Th><Th right>Évolution</Th><Th right>Clics</Th><Th right>Impressions</Th><Th right>CTR</Th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {visible.slice(0, 500).map(q => (
                  <tr key={q.query} onClick={() => setKeyword(k => (k === q.query ? '' : q.query))} className={`cursor-pointer hover:bg-slate-50 ${keyword === q.query ? 'bg-blue-50' : ''}`}>
                    <Td>{q.query}</Td><Td right>{number(q.position)}</Td>
                    <Td right>{!before ? '–' : q.before == null ? <span className="text-xs font-medium text-blue-700">nouvelle</span> : <Delta now={q.position} before={q.before} lowerIsBetter />}</Td>
                    <Td right>{nf(q.clicks)}</Td><Td right>{nf(q.impressions)}</Td><Td right>{number(q.ctr)} %</Td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          )}
        </Panel>

        <Panel title="Détails" action={<Select value={detail} onChange={e => setDetail(e.target.value)} aria-label="Rapport" className="!w-56 !py-1">{DETAILS.map(d => <option key={d}>{d}</option>)}</Select>}>
          {!detailSheet?.rows.length ? <Empty>Aucune donnée.</Empty> : (
            <div className="max-h-[28rem] overflow-auto"><table className="min-w-full divide-y divide-slate-100">
              <thead className="sticky top-0 bg-slate-50"><tr>{detailSheet.columns.map(c => <Th key={c}>{c}</Th>)}</tr></thead>
              <tbody className="divide-y divide-slate-100">{detailSheet.rows.slice(0, 200).map((r, i) => <tr key={i}>{r.map((v, j) => <Td key={j}><span className="block max-w-[26rem] truncate" title={String(v)}>{typeof v === 'number' ? number(v) : v}</span></Td>)}</tr>)}</tbody>
            </table></div>
          )}
        </Panel>
      </>}
    </div>
  );
}
