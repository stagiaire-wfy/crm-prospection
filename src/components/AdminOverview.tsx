import { useEffect, useState } from 'react';
import { Building2, Wallet, AlertTriangle, ScrollText, FileSignature, type LucideIcon } from 'lucide-react';
import { supabase } from '../lib/supabase';

type Kpi = { label: string; value: string; hint?: string; icon: LucideIcon; to: string; tone?: 'warn'; chip: string };

const euros = (cents: number) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(cents / 100);

export default function AdminOverview({ onNavigate }: { onNavigate: (page: string) => void }) {
  const [kpis, setKpis] = useState<Kpi[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      const [clients, abos, factures, devis, contrats] = await Promise.all([
        supabase.from('clients').select('statut'),
        supabase.from('abonnements').select('montant_ht').eq('statut', 'actif'),
        supabase.from('factures').select('statut,total_ttc,date_echeance'),
        supabase.from('devis').select('statut'),
        supabase.from('contrats').select('statut'),
      ]);
      if (!alive) return;
      if (clients.error || abos.error || factures.error || devis.error || contrats.error) { setError(true); return; }

      const today = new Date().toISOString().slice(0, 10);
      const actifs = (clients.data ?? []).filter(c => c.statut === 'client').length;
      const mrr = (abos.data ?? []).reduce((s, a) => s + (a.montant_ht || 0), 0);
      const impayees = (factures.data ?? []).filter(f => ['envoyee', 'en_retard'].includes(f.statut) && (f.statut === 'en_retard' || (f.date_echeance && f.date_echeance < today)));
      const devisOuverts = (devis.data ?? []).filter(d => d.statut === 'envoye').length;
      const contratsActifs = (contrats.data ?? []).filter(c => ['signe', 'actif', 'en_cours'].includes(c.statut)).length;

      setKpis([
        { label: 'Clients actifs', value: String(actifs), hint: `${clients.data?.length ?? 0} fiches au total`, icon: Building2, to: 'adm:/clients', chip: 'bg-violet-50 text-violet-600' },
        { label: 'Revenu récurrent / mois', value: euros(mrr), hint: `${abos.data?.length ?? 0} abonnements actifs (HT)`, icon: Wallet, to: 'adm:/abonnements', chip: 'bg-emerald-50 text-emerald-600' },
        { label: 'Factures en retard', value: String(impayees.length), hint: impayees.length ? euros(impayees.reduce((s, f) => s + (f.total_ttc || 0), 0)) + ' TTC à relancer' : 'Rien à relancer', icon: AlertTriangle, to: 'adm:/factures', tone: impayees.length ? 'warn' : undefined, chip: impayees.length ? 'bg-amber-50 text-amber-600' : 'bg-slate-100 text-slate-500' },
        { label: 'Devis en attente', value: String(devisOuverts), hint: 'Envoyés, sans réponse', icon: ScrollText, to: 'adm:/devis', chip: 'bg-blue-50 text-blue-600' },
        { label: 'Contrats en cours', value: String(contratsActifs), icon: FileSignature, to: 'adm:/contrats', chip: 'bg-cyan-50 text-cyan-600' },
      ]);
    })();
    return () => { alive = false; };
  }, []);

  if (error) return null;

  return (
    <section>
      <h2 className="mb-3 text-sm font-semibold text-slate-900">Clients et revenus</h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {(kpis ?? Array.from({ length: 5 }, () => null)).map((k, i) =>
          k ? (
            <button key={k.label} onClick={() => onNavigate(k.to)} className="rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-slate-300 hover:bg-slate-50">
              <div className="flex items-center gap-2 text-xs text-slate-500"><span className={`flex h-6 w-6 items-center justify-center rounded-md ${k.chip}`}><k.icon className="h-3.5 w-3.5" /></span>{k.label}</div>
              <p className={`mt-2 text-2xl font-semibold tracking-tight ${k.tone === 'warn' ? 'text-amber-700' : 'text-slate-900'}`}>{k.value}</p>
              {k.hint && <p className="mt-1 text-xs text-slate-400">{k.hint}</p>}
            </button>
          ) : (
            <div key={i} className="h-[92px] animate-pulse rounded-xl border border-slate-200 bg-slate-50" />
          ),
        )}
      </div>
    </section>
  );
}
