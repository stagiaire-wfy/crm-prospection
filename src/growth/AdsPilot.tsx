import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Link2, Loader2, RefreshCw } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useBrand } from '../contexts/BrandContext';
import { downloadXlsx, Sheet } from '../lib/xlsx';
import { btn, btnGhost, Empty, Panel, Select, TextInput, nf } from './kit';
import TrendChart from './TrendChart';
import { callFunction, dayLabel, when } from './seoData';
import { AdRow, Totals, daysAgo, groupBy, listDays, total } from './adsMetrics';
import { HeatGrid, Highlights, MetricsTable, TimeBreakdown, dec } from './AdsAnalysis';

export type Platform = 'chatgpt_ads' | 'google_ads';
type Status = { connected: boolean; email: string | null; last_sync?: string; currency?: string };

const NAMES: Record<Platform, string> = { chatgpt_ads: 'ChatGPT Ads', google_ads: 'Google Ads' };
// Le jour même n'est jamais affiché : la régie a besoin d'environ 24 h pour consolider ses chiffres.
const PERIODS = { yesterday: ['Hier', 1, 1], '7': ['7 derniers jours', 7, 1], '30': ['30 derniers jours', 30, 1], '90': ['90 derniers jours', 90, 1] } as const;
const TABLES: Record<string, string> = { campaign_day: 'Campagnes', ad_day: 'Annonces', keyword_day: 'Mots clés', search_term_day: 'Termes de recherche', device_day: 'Appareils', country_day: 'Pays' };

async function readRows(platform: Platform, from: string): Promise<{ rows: AdRow[]; error: string }> {
  const rows: AdRow[] = [];
  for (let start = 0; start < 100_000; start += 1000) {
    const { data, error } = await supabase.from('ads_stats').select('level, entity_id, day, hour, entity_name, campaign_name, impressions, clicks, spend, conversions, extra')
      .eq('platform', platform).gte('day', from).order('day').order('level').order('entity_id').order('hour').range(start, start + 999);
    if (error) return { rows, error: 'La base de données n\'est pas à jour : la migration doit être appliquée.' };
    rows.push(...(data ?? []) as AdRow[]);
    if ((data ?? []).length < 1000) break;
  }
  return { rows, error: '' };
}

export default function AdsPilot({ platform }: { platform: Platform }) {
  const { brand } = useBrand();
  const [status, setStatus] = useState<Status | null>(null);
  const [rows, setRows] = useState<AdRow[]>([]);
  const [period, setPeriod] = useState<keyof typeof PERIODS>('30');
  const [campaign, setCampaign] = useState('');
  const [chosenDay, setHourDay] = useState(''); // vide : dernier jour disposant de données
  const [table, setTable] = useState('campaign_day');
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const check = useCallback(async () => {
    const r = await callFunction<Record<Platform, Status>>('ads-sync', { action: 'status' });
    if (r.error) { setMessage(r.error); return; }
    setStatus(r[platform]);
  }, [platform]);
  const load = useCallback(async () => {
    const r = await readRows(platform, daysAgo(180));
    if (r.error) setMessage(r.error);
    setRows(r.rows);
  }, [platform]);
  const sync = useCallback(async () => {
    setBusy(true); setMessage('');
    const r = await callFunction<{ saved: number; errors: string[] }>('ads-sync', { action: 'sync', platform, days: 90 });
    setBusy(false);
    if (r.error) setMessage(r.error); else if (r.errors.length) setMessage(r.errors.join(' · '));
    await check(); await load();
  }, [platform, check, load]);

  useEffect(() => { if (brand.code === 'webfityou') { setStatus(null); setRows([]); setMessage(''); setCampaign(''); void check(); void load(); } }, [brand.code, check, load]);
  // À l'ouverture, actualisation si les données ont plus d'une heure.
  const stale = status?.connected && (!status.last_sync || Date.now() - new Date(status.last_sync).getTime() > 3_600_000);
  const [autoDone, setAutoDone] = useState<Platform | null>(null);
  useEffect(() => { if (stale && autoDone !== platform) { setAutoDone(platform); void sync(); } }, [stale, autoDone, platform, sync]);
  useEffect(() => {
    if (platform !== 'google_ads' || status?.connected) return;
    window.addEventListener('focus', check);
    return () => window.removeEventListener('focus', check);
  }, [platform, status?.connected, check]);

  const currency = status?.currency || 'EUR';
  const money = (n: number | null) => n == null ? '–' : new Intl.NumberFormat('fr-FR', { style: 'currency', currency, maximumFractionDigits: 2 }).format(n);

  const [, back, until] = PERIODS[period];
  const from = daysAgo(back), to = daysAgo(until);
  const span = back - until + 1;
  const scoped = useMemo(() => rows.filter(r => !campaign || r.campaign_name === campaign), [rows, campaign]);
  const campaigns = useMemo(() => [...new Set(rows.filter(r => r.level === 'campaign_day' || r.level === 'campaign_hour').map(r => r.campaign_name ?? ''))].filter(Boolean).sort(), [rows]);
  const within = (r: AdRow, a: string, b: string) => r.day >= a && r.day <= b;
  const campaignDays = scoped.filter(r => r.level === 'campaign_day');
  const hourly = scoped.filter(r => r.level === 'campaign_hour' && r.day <= daysAgo(1));
  const now = total(campaignDays.filter(r => within(r, from, to)));
  const previous = total(campaignDays.filter(r => within(r, daysAgo(back + span), daysAgo(until + span))));

  const byDay = groupBy(campaignDays, r => r.day);
  const daily = listDays(from, to).map(d => ({ d, t: total(byDay.get(d) ?? []) }));
  const curve = (value: (t: Totals) => number | null) => daily.map(x => ({ label: dayLabel(x.d), value: value(x.t) }));

  const hourDay = chosenDay || hourly.reduce((latest, r) => (r.day > latest ? r.day : latest), '') || daysAgo(1);
  const dayHours = groupBy(hourly.filter(r => r.day === hourDay), r => String(r.hour));
  const hours = Array.from({ length: 24 }, (_, h) => ({ h, t: total(dayHours.get(String(h)) ?? []) }));
  const periodHours = hourly.filter(r => within(r, from, to));
  const profile = groupBy(periodHours, r => String(r.hour));

  const periodDays = campaignDays.filter(r => within(r, from, to));
  const periodAds = scoped.filter(r => r.level === 'ad_day' && within(r, from, to));
  const NOTES: Record<string, string> = { statut: 'statut', budget_jour: 'budget / jour', validation: 'validation', correspondance: 'correspondance', niveau_qualite: 'niveau de qualité', type: 'type' };
  const tableLines = [...groupBy(scoped.filter(r => r.level === table && within(r, from, to)), r => r.entity_id)].map(([id, g]) => {
    const last = g[g.length - 1];
    const extra = Object.entries(last.extra ?? {}).filter(([k, v]) => NOTES[k] && v != null && v !== '').map(([k, v]) => `${NOTES[k]} : ${v}`);
    return { key: id, label: last.entity_name || id, note: [table === 'campaign_day' ? null : last.campaign_name, ...extra].filter(Boolean).join(' · '), t: total(g) };
  });
  // Rythme des 7 derniers jours complets, prolongé sur 30 jours.
  const lastWeek = total(campaignDays.filter(r => within(r, daysAgo(7), daysAgo(1)))).spend;
  const activeDays = daily.filter(x => x.t.impressions > 0).length;
  let running = 0;
  const cumulative = daily.map(x => ({ label: dayLabel(x.d), value: (running += x.t.spend) }));
  const available = Object.keys(TABLES).filter(level => rows.some(r => r.level === level));

  if (brand.code !== 'webfityou') return <Panel><Empty>Le pilotage publicitaire est disponible dans l'espace WebFitYou.</Empty></Panel>;

  const saveKey = async () => {
    setBusy(true); setMessage('');
    const r = await callFunction<{ success: boolean }>('ads-sync', { action: 'save_key', key });
    setBusy(false);
    if (r.error) { setMessage(r.error); return; }
    setKey(''); await check();
  };
  const connectGoogle = async () => {
    const tab = window.open('', '_blank');
    if (tab) tab.opener = null;
    const r = await callFunction<{ url: string }>('google-seo', { action: 'connect', service: 'google_ads' });
    if (r.error) { tab?.close(); setMessage(r.error); return; }
    if (tab) tab.location.href = r.url; else window.location.href = r.url;
  };
  const excel = () => {
    const sheet = (name: string, list: AdRow[]): Sheet => ({
      name, columns: ['Jour', 'Heure', 'Nom', 'Campagne', 'Impressions', 'Clics', 'Dépense', 'CPC', 'Conversions'],
      rows: list.map(r => [r.day, r.hour < 0 ? '' : r.hour, r.entity_name ?? '', r.campaign_name ?? '', Number(r.impressions), Number(r.clicks), Number(r.spend), Number(r.clicks) ? Math.round((Number(r.spend) / Number(r.clicks)) * 100) / 100 : '', Number(r.conversions)]),
    });
    const sheets = [sheet('Heure par heure', hourly.filter(r => within(r, from, to))), ...available.map(level => sheet(TABLES[level], scoped.filter(r => r.level === level && within(r, from, to))))];
    downloadXlsx(sheets, `${platform}-${from}-${to}.xlsx`);
  };

  const tiles: [string, string, number | null, number | null, boolean?][] = [
    ['Dépense', money(now.spend), now.spend, previous.spend],
    ['Impressions', nf(now.impressions), now.impressions, previous.impressions],
    ['Clics', nf(now.clicks), now.clicks, previous.clicks],
    ['CTR', now.ctr == null ? '–' : `${dec(now.ctr)} %`, now.ctr, previous.ctr],
    ['CPC moyen', money(now.cpc), now.cpc, previous.cpc, true],
    ['CPM', money(now.cpm), now.cpm, previous.cpm, true],
    ['Conversions', dec(now.conversions, 0), now.conversions, previous.conversions],
    ['Coût / conversion', money(now.cpa), now.cpa, previous.cpa, true],
    ['Taux de conversion', now.cvr == null ? '–' : `${dec(now.cvr)} %`, now.cvr, previous.cvr],
    ['Dépense par jour actif', money(activeDays ? now.spend / activeDays : null), null, null],
    ['Clics par jour actif', activeDays ? dec(now.clicks / activeDays, 1) : '–', null, null],
    ['Projection sur 30 jours', money((lastWeek / 7) * 30), null, null],
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-4">
        <div className="mr-auto"><h2 className="text-sm font-semibold text-slate-900">{NAMES[platform]}</h2>
          <p className="text-xs text-slate-500">{status?.connected ? (status.last_sync ? `Actualisé le ${when(status.last_sync)}` : 'Connecté, pas encore actualisé') : 'Non connecté'}</p></div>
        {status?.connected && <>
          <button type="button" onClick={() => void sync()} disabled={busy} className={btn}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}{busy ? 'Lecture…' : 'Actualiser'}</button>
          <button type="button" onClick={excel} disabled={!rows.length} className={btnGhost}><Download className="h-4 w-4" />Excel</button>
        </>}
        {platform === 'google_ads' && status && <button type="button" onClick={() => void connectGoogle()} className={status.connected ? btnGhost : btn}><Link2 className="h-4 w-4" />{status.connected ? 'Reconnecter' : 'Connecter Google Ads'}</button>}
      </div>
      {platform === 'chatgpt_ads' && status && !status.connected && (
        <form onSubmit={e => { e.preventDefault(); void saveKey(); }} className="rounded-xl border border-slate-200 bg-white p-4">
          <label className="block text-sm font-medium text-slate-900" htmlFor="ads-key">Clé API ChatGPT Ads (lecture seule conseillée)</label>
          <p className="mb-2 text-xs text-slate-500">Elle est enregistrée côté serveur et ne peut plus être relue depuis le navigateur.</p>
          <div className="flex flex-wrap gap-2"><TextInput id="ads-key" type="password" autoComplete="off" value={key} onChange={e => setKey(e.target.value)} className="!w-96" /><button type="submit" disabled={busy || !key.trim()} className={btn}>Vérifier et enregistrer</button></div>
        </form>
      )}
      {message && <p role="status" className="rounded-lg bg-amber-50 px-4 py-2 text-sm text-amber-800">{message}</p>}

      {!rows.length ? <Panel><Empty>{busy ? 'Lecture en cours…' : 'Aucune statistique enregistrée pour le moment.'}</Empty></Panel> : <>
        <div className="flex flex-wrap gap-2">
          <Select value={period} onChange={e => setPeriod(e.target.value as keyof typeof PERIODS)} aria-label="Période" className="!w-48">{Object.entries(PERIODS).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}</Select>
          <Select value={campaign} onChange={e => setCampaign(e.target.value)} aria-label="Campagne" className="!w-72"><option value="">Toutes les campagnes</option>{campaigns.map(c => <option key={c}>{c}</option>)}</Select>
          <span className="self-center text-xs text-slate-400">Chiffres arrêtés à la veille.</span>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {tiles.map(([label, value, current, before, lowerIsBetter]) => {
            const change = current != null && before ? ((current - before) / before) * 100 : null;
            return (
              <div key={label} className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs text-slate-500">{label}</p>
                <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{value}</p>
                {change != null && <p className={`mt-1 text-xs ${label === 'Dépense' || Math.abs(change) < 0.5 ? 'text-slate-500' : (change < 0) === Boolean(lowerIsBetter) ? 'text-emerald-700' : 'text-red-700'}`}>{change >= 0 ? '▲' : '▼'} {dec(Math.abs(change), 0)} % vs période précédente</p>}
              </div>
            );
          })}
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <TrendChart title="Dépense par jour" kind="bar" points={curve(t => t.spend)} format={n => money(n)} />
          <TrendChart title="Clics par jour" points={curve(t => t.clicks)} />
          <TrendChart title="CPC moyen par jour" points={curve(t => t.cpc)} format={n => money(n)} />
          <TrendChart title="CTR par jour" points={curve(t => t.ctr)} format={n => `${dec(n)} %`} />
          <TrendChart title="Impressions par jour" points={curve(t => t.impressions)} />
          <TrendChart title="CPM par jour" points={curve(t => t.cpm)} format={n => money(n)} />
          <TrendChart title="Conversions par jour" kind="bar" points={curve(t => t.conversions)} />
          <TrendChart title="Dépense cumulée sur la période" points={cumulative} format={n => money(n)} />
        </div>

        <Highlights hourly={periodHours} days={periodDays} ads={periodAds} money={money} />
        <HeatGrid hourly={periodHours} money={money} />

        <Panel title="Heure par heure" action={<input type="date" value={hourDay} max={daysAgo(1)} onChange={e => setHourDay(e.target.value > daysAgo(1) ? daysAgo(1) : e.target.value)} aria-label="Jour" className="rounded-lg border border-slate-300 px-2 py-1 text-sm" />}>
          <div className="grid gap-4 p-4 lg:grid-cols-2">
            <TrendChart title="CPC par heure" kind="bar" points={hours.map(x => ({ label: `${x.h} h`, value: x.t.cpc }))} format={n => money(n)} />
            <TrendChart title="Clics par heure" kind="bar" points={hours.map(x => ({ label: `${x.h} h`, value: x.t.clicks }))} />
          </div>
          <MetricsTable first="Heure" money={money} hideConversions lines={hours.map(x => ({ key: String(x.h), order: x.h, label: `${x.h} h – ${x.h + 1} h`, t: x.t }))} />
        </Panel>

        <div className="grid gap-4 lg:grid-cols-2">
          <TrendChart title="Profil horaire : CPC moyen sur la période" kind="bar" points={Array.from({ length: 24 }, (_, h) => ({ label: `${h} h`, value: total(profile.get(String(h)) ?? []).cpc }))} format={n => money(n)} />
          <TrendChart title="Profil horaire : clics sur la période" kind="bar" points={Array.from({ length: 24 }, (_, h) => ({ label: `${h} h`, value: total(profile.get(String(h)) ?? []).clicks }))} />
        </div>
        <TimeBreakdown days={periodDays} hourly={periodHours} money={money} />

        <Panel title="Détail" action={<Select value={table} onChange={e => setTable(e.target.value)} aria-label="Niveau" className="!w-52 !py-1">{available.map(level => <option key={level} value={level}>{TABLES[level]}</option>)}</Select>}>
          <MetricsTable key={table} first={TABLES[table]} lines={tableLines} money={money} initial="spend" />
        </Panel>
      </>}
    </div>
  );
}
