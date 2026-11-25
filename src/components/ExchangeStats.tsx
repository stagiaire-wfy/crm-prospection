import { useMemo, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { SeriesChart } from './charts';
import { dateKeyInTimezone } from '../lib/timezone';

type Row = { date_heure: string; type: string; resultat: string | null; qualite?: number | null; user_id?: string | null };

// Dates manipulées sous forme de clés « AAAA-MM-JJ » (fuseau de l'utilisateur), comparables comme du texte.
const toDate = (key: string) => { const [y, m, d] = key.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const toKey = (date: Date) => date.toISOString().slice(0, 10);
const addDays = (key: string, n: number) => { const d = toDate(key); d.setUTCDate(d.getUTCDate() + n); return toKey(d); };
const mondayOf = (key: string) => addDays(key, -((toDate(key).getUTCDay() + 6) % 7));
const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

type Range = { from: string; to: string };
type Period = { id: string; label: string; vs: string; cur: Range; prev: Range };

function periods(today: string): Period[] {
  const [y, m, d] = today.split('-').map(Number);
  const monday = mondayOf(today);
  const elapsed = Math.round((toDate(today).getTime() - toDate(monday).getTime()) / 86400000);
  const py = m === 1 ? y - 1 : y, pm = m === 1 ? 12 : m - 1;
  const pad = (n: number) => String(n).padStart(2, '0');
  return [
    { id: 'jour', label: "Aujourd'hui", vs: 'hier', cur: { from: today, to: today }, prev: { from: addDays(today, -1), to: addDays(today, -1) } },
    { id: 'semaine', label: 'Cette semaine', vs: 'la semaine dernière à date', cur: { from: monday, to: today }, prev: { from: addDays(monday, -7), to: addDays(monday, -7 + elapsed) } },
    { id: 'mois', label: 'Ce mois', vs: 'le mois dernier à date', cur: { from: `${y}-${pad(m)}-01`, to: today }, prev: { from: `${py}-${pad(pm)}-01`, to: `${py}-${pad(pm)}-${pad(Math.min(d, daysInMonth(py, pm)))}` } },
  ];
}

const isAnswer = (r: Row) => !!r.resultat && r.resultat !== 'Pas de réponse';

function summarize(rows: Row[], range: Range, tz: string) {
  const inside = rows.filter(r => { const k = dateKeyInTimezone(r.date_heure, tz); return k >= range.from && k <= range.to; });
  const rated = inside.filter(r => r.qualite != null);
  return {
    total: inside.length,
    calls: inside.filter(r => r.type === 'Appel').length,
    answers: inside.filter(isAnswer).length,
    interested: inside.filter(r => r.resultat === 'Intéressé').length,
    quality: rated.length ? rated.reduce((s, r) => s + (r.qualite as number), 0) / rated.length : null,
  };
}

function Delta({ cur, prev, vs }: { cur: number; prev: number; vs: string }) {
  if (cur === 0 && prev === 0) return <span className="inline-flex items-center gap-1 text-xs text-slate-400"><Minus className="h-3 w-3" />Aucun échange</span>;
  if (prev === 0) return <span className="inline-flex items-center gap-0.5 text-xs font-medium text-emerald-600"><ArrowUpRight className="h-3.5 w-3.5" />Nouveau<span className="ml-1 font-normal text-slate-400">vs {vs}</span></span>;
  const pct = ((cur - prev) / prev) * 100;
  const up = pct >= 0;
  return (
    <span className={`inline-flex items-center gap-0.5 text-xs font-medium ${up ? 'text-emerald-600' : 'text-red-600'}`}>
      {up ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
      {up ? '+' : ''}{pct.toLocaleString('fr-FR', { maximumFractionDigits: 0 })} %
      <span className="ml-1 font-normal text-slate-400">vs {vs}</span>
    </span>
  );
}

export default function ExchangeStats({ rows, timezone, profileId }: { rows: Row[]; timezone: string; profileId?: string }) {
  const [scope, setScope] = useState<'team' | 'me'>('team');
  const [days, setDays] = useState<7 | 30 | 90>(30);
  const today = dateKeyInTimezone(new Date(), timezone);
  const scoped = useMemo(() => (scope === 'me' && profileId ? rows.filter(r => r.user_id === profileId) : rows), [rows, scope, profileId]);
  const list = useMemo(() => periods(today), [today]);
  const stats = useMemo(() => list.map(p => ({ p, cur: summarize(scoped, p.cur, timezone), prev: summarize(scoped, p.prev, timezone) })), [list, scoped, timezone]);

  const series = useMemo(() => {
    const keys = Array.from({ length: days }, (_, i) => addDays(today, i - (days - 1)));
    const byDay = new Map<string, { total: number; interested: number }>(keys.map(k => [k, { total: 0, interested: 0 }]));
    for (const r of scoped) {
      const slot = byDay.get(dateKeyInTimezone(r.date_heure, timezone));
      if (!slot) continue;
      slot.total += 1;
      if (r.resultat === 'Intéressé') slot.interested += 1;
    }
    const label = (k: string) => `${k.slice(8, 10)}/${k.slice(5, 7)}`;
    return [
      { label: 'Échanges', color: '#3d55e0', points: keys.map(k => ({ x: label(k), y: byDay.get(k)!.total })) },
      { label: 'Intéressés', color: '#7c3aed', points: keys.map(k => ({ x: label(k), y: byDay.get(k)!.interested })) },
    ];
  }, [scoped, days, today, timezone]);

  const seg = (on: boolean) => `rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${on ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-100'}`;

  return (
    <section aria-label="Indicateurs des échanges" className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-900">Votre activité</h2>
        {profileId && (
          <div role="tablist" aria-label="Périmètre" className="flex gap-0.5 rounded-lg border border-slate-200 bg-white p-0.5">
            <button role="tab" aria-selected={scope === 'team'} onClick={() => setScope('team')} className={seg(scope === 'team')}>Équipe</button>
            <button role="tab" aria-selected={scope === 'me'} onClick={() => setScope('me')} className={seg(scope === 'me')}>Moi</button>
          </div>
        )}
      </div>
      <div className="grid gap-4 lg:grid-cols-5">
        <div className="space-y-2 lg:col-span-2">
          {stats.map(({ p, cur, prev }) => (
            <div key={p.id} className="rounded-lg border border-slate-100 bg-slate-50/60 px-3.5 py-2.5">
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-xs font-medium text-slate-500">{p.label}</p>
                <Delta cur={cur.total} prev={prev.total} vs={p.vs} />
              </div>
              <div className="mt-0.5 flex flex-wrap items-baseline gap-x-4 gap-y-0.5">
                <p className="text-2xl font-semibold tracking-tight text-slate-900">{cur.total}<span className="ml-1 text-xs font-normal text-slate-400">échange{cur.total > 1 ? 's' : ''}</span></p>
                <p className="text-xs text-slate-500">
                  <span className="font-medium text-slate-700">{cur.calls}</span> appel{cur.calls > 1 ? 's' : ''} ·{' '}
                  <span className="font-medium text-slate-700">{cur.answers}</span> réponse{cur.answers > 1 ? 's' : ''} ·{' '}
                  <span className="font-medium text-violet-700">{cur.interested}</span> intéressé{cur.interested > 1 ? 's' : ''}
                  {cur.quality != null && <> · qualité <span className="font-medium text-slate-700">{cur.quality.toLocaleString('fr-FR', { maximumFractionDigits: 1 })}/5</span></>}
                </p>
              </div>
            </div>
          ))}
        </div>
        <div className="lg:col-span-3">
          <div className="mb-1 flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Évolution par jour</p>
            <div role="tablist" aria-label="Période du graphique" className="flex gap-0.5 rounded-lg border border-slate-200 bg-white p-0.5">
              {([7, 30, 90] as const).map(n => <button key={n} role="tab" aria-selected={days === n} onClick={() => setDays(n)} className={seg(days === n)}>{n} j</button>)}
            </div>
          </div>
          <SeriesChart series={series} kind="line" />
        </div>
      </div>
    </section>
  );
}
