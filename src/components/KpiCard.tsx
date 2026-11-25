import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import InfoTip from '../ui/InfoTip';
import { DOMAINS, fmtValue, type Data, type Kpi, type Win } from '../lib/kpis';

// Carte d'un indicateur : valeur, comparaison avec la période précédente et définition.
export default function KpiCard({ k, data, cur, prev }: { k: Kpi; data: Data | null; cur: Win; prev: Win }) {
  const blocked = !data || (k.needs ?? []).some(n => data.missing.has(n));
  const v = blocked ? null : k.compute(data!, cur);
  const p = blocked || k.snapshot ? null : k.compute(data!, prev);
  const delta = v != null && p != null && p !== 0 ? ((v - p) / Math.abs(p)) * 100 : null;
  const good = delta == null ? null : (delta >= 0) === k.goodWhenUp;
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs text-slate-500">{k.label}<InfoTip text={k.info} /></p>
        <span className={`flex-shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-medium ${DOMAINS[k.domain].chip}`}>{DOMAINS[k.domain].label}</span>
      </div>
      {!data ? <div className="mt-3 h-8 w-24 animate-pulse rounded bg-slate-100" /> : <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{fmtValue(v, k.fmt)}</p>}
      <p className="mt-1.5 h-4 text-xs">
        {blocked && data ? <span className="text-slate-400">Données non disponibles</span>
          : k.snapshot ? <span className="text-slate-400">À l'instant</span>
          : delta == null ? <span className="inline-flex items-center gap-1 text-slate-400"><Minus className="h-3 w-3" />Pas de comparaison</span>
          : <span className={`inline-flex items-center gap-0.5 font-medium ${good ? 'text-emerald-600' : 'text-red-600'}`}>{delta >= 0 ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}{Math.abs(delta).toLocaleString('fr-FR', { maximumFractionDigits: 0 })} %<span className="ml-1 font-normal text-slate-400">vs période précédente</span></span>}
      </p>
    </div>
  );
}
