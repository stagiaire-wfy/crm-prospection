import { useCallback, useEffect, useState } from 'react';
import { ExternalLink, Upload } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useBrand } from '../contexts/BrandContext';
import type { Sheet } from '../lib/xlsx';
import { btn, btnGhost, Empty, Panel, Stat, Th, Td, nf } from './kit';
import TrendChart from './TrendChart';
import { Snapshot, dayLabel, listSnapshots, loadSheets, sheetNamed, when } from './seoData';
import { readExport } from './genaiImport';

const REPORT = 'https://search.google.com/search-console/performance/search-analytics/ai?resource_id=sc-domain%3Awebfityou.com';

// GEO : impressions de webfityou.com dans les fonctionnalités d'IA générative de la recherche Google.
export default function GenAiPanel() {
  const { brand } = useBrand();
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [sheets, setSheets] = useState<Sheet[]>([]);
  const [previous, setPrevious] = useState<Sheet[]>([]);
  const [message, setMessage] = useState('');

  const refresh = useCallback(async () => {
    const r = await listSnapshots('google_genai');
    if (r.error) { setMessage(r.error); return; }
    setSnapshots(r.snapshots);
    setSheets(r.snapshots[0] ? await loadSheets(r.snapshots[0].id) : []);
    setPrevious(r.snapshots[1] ? await loadSheets(r.snapshots[1].id) : []);
  }, []);
  useEffect(() => { if (brand.code === 'webfityou') void refresh(); }, [brand.code, refresh]);

  if (brand.code !== 'webfityou') return null;

  const importFiles = async (files: File[]) => {
    setMessage('');
    try {
      const parsed = await readExport(files);
      const days = sheetNamed(parsed, 'Jours')?.rows ?? [];
      const total = (days.length ? days : sheetNamed(parsed, 'Pages')?.rows ?? []).reduce((sum, r) => sum + Number(r[1]), 0);
      const iso = (v: unknown) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? String(v) : null);
      const { error } = await supabase.from('seo_snapshots').insert({ kind: 'google_genai', period_start: iso(days[0]?.[0]), period_end: iso(days[days.length - 1]?.[0]), totals: { impressions: total }, sheets: parsed });
      if (error) throw new Error(error.message);
      await refresh();
    } catch (e) { setMessage((e as Error).message); }
  };

  const [latest, before] = snapshots;
  const days = sheetNamed(sheets, 'Jours')?.rows ?? [];
  const pages = sheetNamed(sheets, 'Pages')?.rows ?? [];
  const oldPages = new Map((sheetNamed(previous, 'Pages')?.rows ?? []).map(r => [r[0], Number(r[1])]));
  const diff = latest && before ? latest.totals.impressions - before.totals.impressions : null;

  return (
    <section className="mb-5 space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-4">
        <div className="mr-auto">
          <h2 className="text-sm font-semibold text-slate-900">Google · Performance IA générative</h2>
          <p className="text-xs text-slate-500">Google ne fournit pas d'API pour ce rapport : exportez-le en CSV dans Search Console, puis importez le fichier ici.</p>
        </div>
        <a href={REPORT} target="_blank" rel="noopener noreferrer" className={btnGhost}>1. Exporter dans Search Console<ExternalLink className="h-3.5 w-3.5" /></a>
        <label className={`${btn} cursor-pointer`}><Upload className="h-4 w-4" />2. Importer le fichier<input type="file" accept=".zip,.csv" multiple className="sr-only" onChange={e => { const files = [...(e.target.files ?? [])]; e.target.value = ''; if (files.length) void importFiles(files); }} /></label>
      </div>
      {message && <p role="alert" className="rounded-lg bg-amber-50 px-4 py-2 text-sm text-amber-800">{message}</p>}
      {!latest ? <Panel><Empty>Aucun tirage importé.</Empty></Panel> : <>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          <Stat label="Impressions dans l'IA de Google" value={nf(latest.totals.impressions)} hint={diff == null ? undefined : `${diff >= 0 ? '+' : ''}${nf(diff)} depuis le tirage précédent`} />
          <Stat label="Pages affichées" value={pages.length} />
          <Stat label="Tirage du" value={new Date(latest.pulled_at).toLocaleDateString('fr-FR')} hint={latest.period_start ? `Période : ${dayLabel(latest.period_start)} au ${dayLabel(latest.period_end!)}` : undefined} />
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <TrendChart title="Impressions IA par jour" points={days.map(r => ({ label: dayLabel(String(r[0])), value: Number(r[1]) }))} />
          <TrendChart title="Impressions IA, d'un tirage à l'autre" points={[...snapshots].reverse().map(s => ({ label: new Date(s.pulled_at).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }), value: s.totals.impressions }))} />
        </div>
        <Panel title="Pages les plus affichées par l'IA">
          {pages.length === 0 ? <Empty>Aucune page.</Empty> : (
            <div className="max-h-80 overflow-auto"><table className="min-w-full divide-y divide-slate-100">
              <thead className="sticky top-0 bg-slate-50"><tr><Th>Page</Th><Th right>Impressions</Th><Th right>Évolution</Th></tr></thead>
              <tbody className="divide-y divide-slate-100">{pages.slice(0, 100).map(r => {
                const change = oldPages.has(r[0]) ? Number(r[1]) - oldPages.get(r[0])! : null;
                return <tr key={String(r[0])}><Td>{r[0]}</Td><Td right>{nf(Number(r[1]))}</Td><Td right muted>{change == null ? '–' : `${change >= 0 ? '+' : ''}${change}`}</Td></tr>;
              })}</tbody>
            </table></div>
          )}
        </Panel>
        <p className="text-xs text-slate-400">{snapshots.length} tirage(s) conservé(s). Dernier : {when(latest.pulled_at)}.</p>
      </>}
    </section>
  );
}
