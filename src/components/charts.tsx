import { useState } from 'react';
import { fmtValue, type Fmt } from '../lib/kpis';
import type { Series, Slice } from '../lib/charts';

const W = 640, H = 220, PAD = { l: 52, r: 12, t: 12, b: 26 };

// Courbes et barres sur un axe commun. Les points vides (null) interrompent le tracé.
export function SeriesChart({ series, kind, fmt = 'int' }: { series: Series[]; kind: 'line' | 'bar'; fmt?: Fmt }) {
  const [hover, setHover] = useState<number | null>(null);
  const n = series[0]?.points.length ?? 0;
  const max = Math.max(1, ...series.flatMap(s => s.points.map(p => p.y ?? 0)));
  const nice = (() => { const p = Math.pow(10, Math.floor(Math.log10(max))); return Math.ceil(max / p) * p; })();
  const iw = W - PAD.l - PAD.r, ih = H - PAD.t - PAD.b;
  const x = (i: number) => PAD.l + (n <= 1 ? iw / 2 : (i / (n - 1)) * iw);
  const bw = Math.max(4, Math.min(28, iw / Math.max(1, n) / (series.length + 0.6)));
  const bx = (i: number, si: number) => PAD.l + ((i + 0.5) / n) * iw - (bw * series.length) / 2 + si * bw;
  const y = (v: number) => PAD.t + ih - (v / nice) * ih;
  const step = Math.max(1, Math.ceil(n / 8));
  if (!n) return <p className="py-10 text-center text-sm text-slate-400">Pas de données sur la période.</p>;
  if (series.every(s => s.points.every(p => !p.y))) return <p className="py-10 text-center text-sm text-slate-400">Aucune donnée sur la période.</p>;
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" onMouseLeave={() => setHover(null)}>
        {[0, 0.25, 0.5, 0.75, 1].map(f => <g key={f}><line x1={PAD.l} x2={W - PAD.r} y1={y(nice * f)} y2={y(nice * f)} stroke="#e2e8f0" strokeDasharray={f ? '3 4' : undefined} /><text x={PAD.l - 8} y={y(nice * f) + 3} textAnchor="end" fontSize="10" fill="#94a3b8">{fmtValue(nice * f, fmt).replace(/ | /g, ' ')}</text></g>)}
        {series[0].points.map((p, i) => i % step === 0 && <text key={i} x={kind === 'bar' ? PAD.l + ((i + 0.5) / n) * iw : x(i)} y={H - 8} textAnchor="middle" fontSize="10" fill="#94a3b8">{p.x}</text>)}
        {series.map((s, si) => kind === 'bar'
          ? s.points.map((p, i) => <rect key={i} x={bx(i, si)} y={y(p.y ?? 0)} width={bw} height={Math.max(0, PAD.t + ih - y(p.y ?? 0))} rx="2" fill={s.color} opacity={hover == null || hover === i ? 1 : 0.45} />)
          : (<g key={si}>
              <path d={s.points.map((p, i) => (p.y == null ? '' : `${i > 0 && s.points[i - 1].y != null ? 'L' : 'M'}${x(i)},${y(p.y)}`)).join(' ')} fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
              {s.points.map((p, i) => p.y != null && <circle key={i} cx={x(i)} cy={y(p.y)} r={hover === i ? 4 : n <= 16 ? 2.5 : 0} fill="#fff" stroke={s.color} strokeWidth="2" />)}
            </g>))}
        {Array.from({ length: n }, (_, i) => <rect key={i} x={kind === 'bar' ? PAD.l + (i / n) * iw : x(i) - iw / n / 2} y={PAD.t} width={iw / n} height={ih} fill="transparent" onMouseEnter={() => setHover(i)} />)}
      </svg>
      <div className="mt-1 flex min-h-5 flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
        {series.map(s => <span key={s.label} className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: s.color }} />{s.label}{hover != null && <strong className="font-semibold text-slate-900">{fmtValue(s.points[hover]?.y ?? null, fmt)}</strong>}</span>)}
        {hover != null && <span className="ml-auto text-slate-400">{series[0].points[hover]?.x}</span>}
      </div>
    </div>
  );
}

// Camembert en anneau avec légende et pourcentages.
export function Donut({ slices }: { slices: Slice[] }) {
  const total = slices.reduce((s, x) => s + x.value, 0);
  const R = 56, CIRC = 2 * Math.PI * R;
  if (!total) return <p className="py-10 text-center text-sm text-slate-400">Aucune donnée sur la période.</p>;
  let offset = 0;
  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row">
      <svg viewBox="0 0 160 160" className="h-40 w-40 flex-shrink-0 -rotate-90" role="img">
        <circle cx="80" cy="80" r={R} fill="none" stroke="#f1f5f9" strokeWidth="22" />
        {slices.map(s => { const len = (s.value / total) * CIRC; const el = <circle key={s.label} cx="80" cy="80" r={R} fill="none" stroke={s.color} strokeWidth="22" strokeDasharray={`${Math.max(0, len - 1.5)} ${CIRC}`} strokeDashoffset={-offset}><title>{`${s.label} : ${s.value}`}</title></circle>; offset += len; return el; })}
        <g className="rotate-90" style={{ transformOrigin: '80px 80px' }}><text x="80" y="78" textAnchor="middle" fontSize="22" fontWeight="600" fill="#171717">{total.toLocaleString('fr-FR')}</text><text x="80" y="95" textAnchor="middle" fontSize="10" fill="#94a3b8">au total</text></g>
      </svg>
      <ul className="w-full min-w-0 flex-1 space-y-1.5 text-sm">
        {slices.map(s => <li key={s.label} className="flex items-center gap-2"><span className="h-2.5 w-2.5 flex-shrink-0 rounded-full" style={{ background: s.color }} /><span className="min-w-0 flex-1 truncate text-slate-700">{s.label}</span><span className="tabular-nums text-slate-900">{s.value.toLocaleString('fr-FR')}</span><span className="w-12 text-right text-xs tabular-nums text-slate-400">{Math.round((s.value / total) * 100)} %</span></li>)}
      </ul>
    </div>
  );
}
