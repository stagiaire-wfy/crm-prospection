import { useState } from 'react';
import { Panel, Empty, Select, nf } from './kit';
import { dayLabel } from './seoData';
import { AdRow, Totals, groupBy, total, weekday } from './adsMetrics';

// Analyses détaillées : points clés, grille jour × heure chiffrée, tableaux et classement.
export const WEEKDAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
type Money = (n: number | null) => string;
type Metric = 'cpc' | 'spend' | 'clicks' | 'impressions' | 'ctr' | 'cpm';
const METRICS: Record<Metric, string> = { cpc: 'CPC (prix du clic)', spend: 'Dépense', clicks: 'Clics', impressions: 'Impressions', ctr: 'CTR', cpm: 'CPM' };
export const dec = (n: number | null, digits = 2) => n == null ? '–' : n.toLocaleString('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const percent = (n: number | null) => n == null ? '–' : `${dec(n)} %`;
const format = (metric: Metric, t: Totals, money: Money) =>
  metric === 'cpc' || metric === 'cpm' || metric === 'spend' ? money(t[metric]) : metric === 'ctr' ? percent(t.ctr) : nf(t[metric]);

const hoursOf = (rows: AdRow[]) => {
  const groups = groupBy(rows, r => String(r.hour));
  return Array.from({ length: 24 }, (_, h) => ({ h, t: total(groups.get(String(h)) ?? []) }));
};

export function Highlights({ hourly, days, ads, money }: { hourly: AdRow[]; days: AdRow[]; ads: AdRow[]; money: Money }) {
  const hours = hoursOf(hourly);
  // Seuils : une heure ou une annonce avec trop peu de volume ne veut rien dire.
  const priced = hours.filter(x => x.t.clicks >= 3);
  const best = <T,>(list: T[], score: (x: T) => number) => list.length ? list.reduce((a, b) => (score(b) > score(a) ? b : a)) : null;
  const cheap = best(priced, x => -x.t.cpc!);
  const costly = best(priced, x => x.t.cpc!);
  const busy = best(hours.filter(x => x.t.clicks > 0), x => x.t.clicks);
  const week = [...groupBy(days, r => String(weekday(r.day)))].map(([d, g]) => ({ d: Number(d), t: total(g) }));
  const bestDay = best(week.filter(x => x.t.clicks >= 3), x => x.t.ctr!);
  const byAd = [...groupBy(ads, r => r.entity_id).values()].map(g => ({ name: g[g.length - 1].entity_name ?? '', t: total(g) }));
  const bestCtr = best(byAd.filter(a => a.t.impressions >= 200), a => a.t.ctr!);
  const bestCpa = best(byAd.filter(a => a.t.conversions > 0), a => -a.t.cpa!);

  const cards: [string, string, string][] = [
    ['Heure la moins chère', cheap ? `${cheap.h} h – ${cheap.h + 1} h` : '–', cheap ? `CPC ${money(cheap.t.cpc)} · ${nf(cheap.t.clicks)} clics` : 'Pas assez de clics'],
    ['Heure la plus chère', costly ? `${costly.h} h – ${costly.h + 1} h` : '–', costly ? `CPC ${money(costly.t.cpc)} · ${nf(costly.t.clicks)} clics` : 'Pas assez de clics'],
    ['Heure qui apporte le plus de clics', busy ? `${busy.h} h – ${busy.h + 1} h` : '–', busy ? `${nf(busy.t.clicks)} clics · CPC ${money(busy.t.cpc)}` : ''],
    ['Meilleur jour (CTR)', bestDay ? WEEKDAYS[bestDay.d] : '–', bestDay ? `CTR ${percent(bestDay.t.ctr)} · CPC ${money(bestDay.t.cpc)}` : 'Pas assez de clics'],
    ['Annonce la plus cliquée (CTR)', bestCtr?.name ?? '–', bestCtr ? `CTR ${percent(bestCtr.t.ctr)} · CPC ${money(bestCtr.t.cpc)}` : 'Il faut 200 impressions'],
    ['Annonce la plus rentable', bestCpa?.name ?? '–', bestCpa ? `${money(bestCpa.t.cpa)} par conversion · ${dec(bestCpa.t.conversions, 0)} conv.` : 'Aucune conversion'],
  ];
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {cards.map(([label, value, hint]) => (
        <div key={label} className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">{label}</p>
          <p className="mt-1.5 truncate text-base font-semibold text-slate-900" title={value}>{value}</p>
          <p className="mt-0.5 text-xs text-slate-500">{hint}</p>
        </div>
      ))}
    </div>
  );
}

export function HeatGrid({ hourly, money }: { hourly: AdRow[]; money: Money }) {
  const [metric, setMetric] = useState<Metric>('cpc');
  const cells = groupBy(hourly, r => `${weekday(r.day)}-${r.hour}`);
  const values = new Map([...cells].map(([k, g]) => [k, total(g)]));
  const max = Math.max(0, ...[...values.values()].map(t => t[metric] ?? 0)) || 1;
  const byDay = groupBy(hourly, r => String(weekday(r.day)));
  const byHour = hoursOf(hourly);
  const zones = [...new Set(hourly.map(r => String(r.extra?.fuseau ?? '')).filter(Boolean))];
  const second = (t: Totals) => metric === 'clicks' ? `CPC ${money(t.cpc)}` : `${nf(t.clicks)} clic${t.clicks > 1 ? 's' : ''}`;

  const cell = (t: Totals | undefined, key: string, label: string) => {
    if (!t || (!t.impressions && !t.spend)) return <td key={key} className="rounded-md bg-slate-50 text-center text-slate-300">·</td>;
    const strength = Math.min(1, (t[metric] ?? 0) / max);
    return (
      <td key={key} title={`${label} : ${money(t.spend)} dépensés, ${nf(t.impressions)} impressions, ${nf(t.clicks)} clics, CPC ${money(t.cpc)}, CTR ${percent(t.ctr)}`}
        className={`rounded-md px-1 py-1 text-center ${strength > 0.55 ? 'text-white' : 'text-slate-900'}`} style={{ background: `rgba(42,120,214,${0.08 + 0.92 * strength})` }}>
        <span className="block text-xs font-semibold tabular-nums">{format(metric, t, money)}</span>
        <span className="block text-[10px] tabular-nums opacity-80">{second(t)}</span>
      </td>
    );
  };

  return (
    <Panel title="Prix et résultats : jour de la semaine × heure" action={<Select value={metric} onChange={e => setMetric(e.target.value as Metric)} aria-label="Mesure affichée" className="!w-48 !py-1">{Object.entries(METRICS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>}>
      {!hourly.length ? <Empty>Aucun détail horaire sur la période.</Empty> : (
        <div className="overflow-x-auto p-3">
          <table className="w-full min-w-[720px] border-separate border-spacing-0.5">
            <thead><tr className="text-xs text-slate-500"><th className="w-16 text-left font-medium">Heure</th>{WEEKDAYS.map(d => <th key={d} className="font-medium">{d}</th>)}<th className="font-semibold text-slate-900">Tous les jours</th></tr></thead>
            <tbody>
              {byHour.filter(x => x.t.impressions || x.t.spend).map(({ h, t }) => (
                <tr key={h} className="h-10">
                  <th className="text-left text-xs font-normal text-slate-500">{h} h – {h + 1} h</th>
                  {WEEKDAYS.map((name, d) => cell(values.get(`${d}-${h}`), `${d}`, `${name} ${h} h`))}
                  <td className="rounded-md border border-slate-200 text-center">{t.impressions ? <><span className="block text-xs font-semibold tabular-nums text-slate-900">{format(metric, t, money)}</span><span className="block text-[10px] text-slate-500">{second(t)}</span></> : <span className="text-slate-300">·</span>}</td>
                </tr>
              ))}
              <tr className="h-10">
                <th className="text-left text-xs font-semibold text-slate-900">Journée</th>
                {WEEKDAYS.map((name, d) => { const t = total(byDay.get(String(d)) ?? []); return <td key={name} className="rounded-md border border-slate-200 text-center">{t.impressions ? <><span className="block text-xs font-semibold tabular-nums text-slate-900">{format(metric, t, money)}</span><span className="block text-[10px] text-slate-500">{second(t)}</span></> : <span className="text-slate-300">·</span>}</td>; })}
                <td className="rounded-md bg-slate-900 text-center text-white"><span className="block text-xs font-semibold tabular-nums">{format(metric, total(hourly), money)}</span><span className="block text-[10px] opacity-80">{second(total(hourly))}</span></td>
              </tr>
            </tbody>
          </table>
          <p className="mt-2 text-xs text-slate-400">Plus la case est foncée, plus la valeur est élevée. Les heures sans aucune diffusion sont masquées. Détail horaire du {dayLabel(hourly.reduce((a, r) => (r.day < a ? r.day : a), hourly[0].day))} au {dayLabel(hourly.reduce((a, r) => (r.day > a ? r.day : a), hourly[0].day))}{zones.length ? `, heure ${zones.join(' / ')}` : ''}.</p>
        </div>
      )}
    </Panel>
  );
}

const COLUMNS: [string, keyof Totals, (t: Totals, money: Money) => string][] = [
  ['Impressions', 'impressions', t => nf(t.impressions)], ['Clics', 'clicks', t => nf(t.clicks)], ['CTR', 'ctr', t => percent(t.ctr)],
  ['CPC', 'cpc', (t, m) => m(t.cpc)], ['CPM', 'cpm', (t, m) => m(t.cpm)], ['Dépense', 'spend', (t, m) => m(t.spend)],
  ['Conv.', 'conversions', t => dec(t.conversions, 0)], ['Taux de conv.', 'cvr', t => percent(t.cvr)], ['Coût / conv.', 'cpa', (t, m) => m(t.cpa)],
];

type Line = { key: string; label: string; note?: string; order?: number; t: Totals };
type SortBy = keyof Totals | 'label' | null;

// Tri : les valeurs absentes (CPC sans clic…) restent en bas dans les deux sens.
export function sortLines(lines: Line[], by: SortBy, down: boolean): Line[] {
  if (!by) return lines;
  const way = down ? -1 : 1;
  return [...lines].sort((a, b) => {
    if (by === 'label') return way * (a.order != null && b.order != null ? a.order - b.order : a.label.localeCompare(b.label, 'fr', { numeric: true }));
    const x = a.t[by], y = b.t[by];
    if (x == null || y == null) return x == null ? (y == null ? 0 : 1) : -1;
    return way * (x - y);
  });
}

// Tableau complet : un clic sur un en-tête trie, un second clic inverse le sens.
export function MetricsTable({ first, lines, money, initial, hideConversions }: { first: string; lines: Line[]; money: Money; initial?: keyof Totals; hideConversions?: boolean }) {
  const [sort, setSort] = useState<{ by: SortBy; down: boolean }>({ by: initial ?? null, down: true });
  const sorted = sortLines(lines, sort.by, sort.down);
  const spend = lines.reduce((sum, l) => sum + l.t.spend, 0);
  const columns = hideConversions ? COLUMNS.filter(([, by]) => !['conversions', 'cvr', 'cpa'].includes(by)) : COLUMNS;
  if (!lines.length) return <Empty>Aucune donnée sur la période.</Empty>;

  const header = (label: string, by: Exclude<SortBy, null>, right: boolean) => {
    const active = sort.by === by;
    return (
      <th key={by} aria-sort={active ? (sort.down ? 'descending' : 'ascending') : 'none'} className={`px-2 py-2.5 text-xs font-medium ${right ? 'text-right' : 'sticky left-0 bg-slate-50 pl-4 text-left'}`}>
        <button type="button" title={`Trier par ${label.toLowerCase()}`} onClick={() => setSort(s => ({ by, down: s.by === by ? !s.down : by !== 'label' }))}
          className={`inline-flex items-center gap-1 whitespace-nowrap rounded font-medium hover:text-slate-900 ${active ? 'text-slate-900' : 'text-slate-500'}`}>
          {label}<span aria-hidden className={active ? '' : 'text-slate-300'}>{active ? (sort.down ? '▼' : '▲') : '⇅'}</span>
        </button>
      </th>
    );
  };

  return (
    <div className="max-h-[32rem] overflow-auto">
      <table className="min-w-full divide-y divide-slate-100">
        <thead className="sticky top-0 bg-slate-50"><tr>{header(first, 'label', false)}
          {columns.map(([label, by]) => header(label, by, true))}
          <th className="whitespace-nowrap px-2 py-2.5 pr-4 text-right text-xs font-medium text-slate-500">Part</th></tr></thead>
        <tbody className="divide-y divide-slate-100">
          {sorted.slice(0, 400).map(line => (
            <tr key={line.key}>
              <td className="sticky left-0 bg-white py-2.5 pl-4 pr-2 text-sm text-slate-900"><span className="block min-w-[8rem] max-w-[14rem]">{line.label}{line.note && <span className="block truncate text-xs text-slate-400" title={line.note}>{line.note}</span>}</span></td>
              {columns.map(([label, , render]) => <td key={label} className="whitespace-nowrap px-2 py-2.5 text-right text-[13px] tabular-nums text-slate-900">{render(line.t, money)}</td>)}
              <td className="whitespace-nowrap py-2.5 pl-2 pr-4 text-right text-[13px] tabular-nums text-slate-500">{spend ? `${dec((line.t.spend / spend) * 100, 1)} %` : '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function TimeBreakdown({ days, hourly, money }: { days: AdRow[]; hourly: AdRow[]; money: Money }) {
  const [view, setView] = useState<'day' | 'week' | 'hour'>('day');
  const lines = view === 'day'
    ? [...groupBy(days, r => r.day)].sort((a, b) => b[0].localeCompare(a[0])).map(([d, g]) => ({ key: d, order: Date.parse(d), label: new Date(`${d}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit', month: '2-digit' }), t: total(g) }))
    : view === 'week'
      ? WEEKDAYS.map((name, i) => ({ key: name, order: i, label: name, t: total(days.filter(r => weekday(r.day) === i)) }))
      : hoursOf(hourly).map(({ h, t }) => ({ key: String(h), order: h, label: `${h} h – ${h + 1} h`, t }));
  return (
    <Panel title="Analyse dans le temps" action={<Select value={view} onChange={e => setView(e.target.value as typeof view)} aria-label="Découpage" className="!w-52 !py-1"><option value="day">Jour par jour</option><option value="week">Par jour de la semaine</option><option value="hour">Par heure de la journée</option></Select>}>
      <MetricsTable key={view} first={view === 'hour' ? 'Heure' : 'Jour'} lines={lines} money={money} hideConversions={view === 'hour'} />
      {view === 'hour' && <p className="px-5 py-2 text-xs text-slate-400">La plateforme ne fournit pas les conversions heure par heure.</p>}
    </Panel>
  );
}
