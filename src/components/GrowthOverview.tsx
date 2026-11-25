import { useEffect, useState } from 'react';
import { Filter, Megaphone, Sparkles, type LucideIcon } from 'lucide-react';
import { supabase } from '../lib/supabase';

type Kpi = { label: string; value: string; hint: string; icon: LucideIcon; to: string; chip: string };
const euros = (cents: number) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(cents / 100);

// Bloc « Croissance » du tableau de bord. S'efface si les tables ne sont pas encore créées.
export default function GrowthOverview({ onNavigate }: { onNavigate: (page: string) => void }) {
  const [kpis, setKpis] = useState<Kpi[] | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const since = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
      const [contacts, ads, geo] = await Promise.all([
        supabase.from('contacts').select('origine, statut').gte('created_at', since),
        supabase.from('ad_stats').select('cout, conversions').gte('date', since),
        supabase.from('own_visibility_checks').select('cite').eq('type', 'geo').gte('date', since),
      ]);
      if (!alive || contacts.error || ads.error || geo.error) return;
      const rows = contacts.data ?? [];
      const inbound = rows.filter(r => r.origine === 'inbound').length;
      const spend = (ads.data ?? []).reduce((s, r) => s + (r.cout || 0), 0);
      const conv = (ads.data ?? []).reduce((s, r) => s + (r.conversions || 0), 0);
      const checks = geo.data ?? [];
      const cited = checks.filter(r => r.cite).length;
      setKpis([
        { label: 'Nouveaux prospects (30 j)', value: String(rows.length), hint: `${inbound} inbound · ${rows.length - inbound} outbound`, icon: Filter, to: 'growth-acquisition', chip: 'bg-blue-50 text-blue-600' },
        { label: 'Dépenses publicitaires (30 j)', value: euros(spend), hint: conv ? `${euros(spend / conv)} par conversion` : 'Aucune conversion saisie', icon: Megaphone, to: 'growth-ads', chip: 'bg-orange-50 text-orange-600' },
        { label: 'Citations dans les IA (30 j)', value: checks.length ? `${Math.round((cited / checks.length) * 100)} %` : '–', hint: `${cited} sur ${checks.length} relevé(s) GEO`, icon: Sparkles, to: 'growth-seo-geo', chip: 'bg-violet-50 text-violet-600' },
      ]);
    })();
    return () => { alive = false; };
  }, []);

  if (!kpis) return null;
  return (
    <section>
      <h2 className="mb-3 text-sm font-semibold text-slate-900">Croissance WebFitYou</h2>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {kpis.map(k => (
          <button key={k.label} onClick={() => onNavigate(k.to)} className="rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-slate-300 hover:bg-slate-50">
            <div className="flex items-center gap-2 text-xs text-slate-500"><span className={`flex h-6 w-6 items-center justify-center rounded-md ${k.chip}`}><k.icon className="h-3.5 w-3.5" /></span>{k.label}</div>
            <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{k.value}</p>
            <p className="mt-1 text-xs text-slate-400">{k.hint}</p>
          </button>
        ))}
      </div>
    </section>
  );
}
