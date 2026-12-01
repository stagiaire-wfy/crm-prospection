import { useState } from 'react';

// Courbe ou histogramme à une série, avec une série de comparaison en gris. Infobulle au survol.
export type Point = { label: string; value: number | null; compare?: number | null };
const W = 640, H = 200, PAD = { l: 46, r: 10, t: 10, b: 24 };
const BLUE = '#2a78d6', GRAY = '#b4b2ac';

const short = (n: number) => new Intl.NumberFormat('fr-FR', { notation: Math.abs(n) >= 10_000 ? 'compact' : 'standard', maximumFractionDigits: Math.abs(n) < 10 ? 2 : Math.abs(n) < 100 ? 1 : 0 }).format(n);

export default function TrendChart({ title, points, kind = 'line', format = short, invert, legend }: {
  title: string; points: Point[]; kind?: 'line' | 'bar'; format?: (n: number) => string;
  invert?: boolean; // position moyenne : le meilleur rang (1) est en haut
  legend?: [string, string];
}) {
  const [hover, setHover] = useState<number | null>(null);
  const values = points.flatMap(p => [p.value, p.compare]).filter((v): v is number => v != null && Number.isFinite(v));
  const max = values.length ? Math.max(...values) * 1.08 || 1 : 1;
  const min = invert && values.length ? Math.max(0, Math.min(...values) * 0.92) : 0;
  const innerW = W - PAD.l - PAD.r, innerH = H - PAD.t - PAD.b;
  const slot = innerW / Math.max(points.length, 1);
  const x = (i: number) => PAD.l + slot * (i + 0.5);
  const y = (v: number) => { const ratio = (v - min) / (max - min || 1); return PAD.t + innerH * (invert ? ratio : 1 - ratio); };
  const path = (key: 'value' | 'compare') => points.reduce((d, p, i) => {
    const v = p[key];
    if (v == null) return d;
    return `${d}${i && points[i - 1][key] != null ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
  }, '');
  const every = Math.max(1, Math.ceil(points.length / 7));
  const active = hover != null ? points[hover] : null;

  return (
    <figure className="rounded-xl border border-slate-200 bg-white p-4">
      <figcaption className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-sm font-semibold text-slate-900">{title}</span>
        <span className="text-xs tabular-nums text-slate-500">
          {active ? <>{active.label} : <strong className="text-slate-900">{active.value == null ? '–' : format(active.value)}</strong>{active.compare != null && ` · avant ${format(active.compare)}`}</>
            : legend && <><span className="mr-1 inline-block h-2 w-2 rounded-sm" style={{ background: BLUE }} />{legend[0]}<span className="ml-3 mr-1 inline-block h-2 w-2 rounded-sm" style={{ background: GRAY }} />{legend[1]}</>}
        </span>
      </figcaption>
      {!values.length ? <p className="py-12 text-center text-sm text-slate-400">Aucune donnée.</p> : (
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={title}
          onMouseLeave={() => setHover(null)}
          onMouseMove={e => { const box = e.currentTarget.getBoundingClientRect(); const i = Math.floor(((e.clientX - box.left) / box.width * W - PAD.l) / slot); setHover(i >= 0 && i < points.length ? i : null); }}>
          {[0, 0.5, 1].map(t => {
            const v = min + (max - min) * t;
            return <g key={t}><line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} stroke="#e9e8e4" /><text x={PAD.l - 6} y={y(v) + 3} textAnchor="end" fontSize="10" fill="#8a8984">{format(v)}</text></g>;
          })}
          {points.map((p, i) => i % every === 0 && <text key={i} x={x(i)} y={H - 6} textAnchor="middle" fontSize="10" fill="#8a8984">{p.label}</text>)}
          {hover != null && <line x1={x(hover)} x2={x(hover)} y1={PAD.t} y2={PAD.t + innerH} stroke="#c9c8c3" />}
          {kind === 'bar' ? points.map((p, i) => p.value != null && p.value > 0 && (
            <rect key={i} x={x(i) - Math.max(1, slot - 2) / 2} width={Math.max(1, slot - 2)} y={y(p.value)} height={Math.max(0, PAD.t + innerH - y(p.value))} rx={Math.min(3, slot / 4)} fill={BLUE} opacity={hover == null || hover === i ? 1 : 0.55} />
          )) : <>
            <path d={path('compare')} fill="none" stroke={GRAY} strokeWidth="2" />
            <path d={path('value')} fill="none" stroke={BLUE} strokeWidth="2" strokeLinejoin="round" />
            {points.length <= 12 && points.map((p, i) => p.value != null && <circle key={i} cx={x(i)} cy={y(p.value)} r="4" fill={BLUE} stroke="#fff" strokeWidth="2" />)}
            {active?.value != null && <circle cx={x(hover!)} cy={y(active.value)} r="4" fill={BLUE} stroke="#fff" strokeWidth="2" />}
          </>}
        </svg>
      )}
    </figure>
  );
}
