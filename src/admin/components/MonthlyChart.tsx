import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { SeriesChart } from '../../components/charts';
import { euros, isoDay } from '../lib/suivi';

type Month = { key: string; label: string; recu: number; depense: number };

// Encaissements clients et dépenses professionnelles réelles, sur les 12 derniers mois.
export default function MonthlyChart({ version = 0 }: { version?: number }) {
  const [months, setMonths] = useState<Month[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const now = new Date();
    const list: Month[] = Array.from({ length: 12 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1);
      return { key: isoDay(d).slice(0, 7), label: d.toLocaleDateString('fr-FR', { month: 'short' }), recu: 0, depense: 0 };
    });
    const from = `${list[0].key}-01`;
    Promise.all([
      supabase.from('factures').select('paid_at, date_emission, total_ttc').eq('statut', 'payee'),
      supabase.from('qonto_transactions').select('date_paiement, montant_cents').eq('nature', 'pro').gte('date_paiement', from),
    ]).then(([factures, paiements]) => {
      const failed = factures.error ?? paiements.error;
      if (failed) { setError(failed.message); return; }
      const byKey = new Map(list.map(m => [m.key, m]));
      for (const f of factures.data ?? []) {
        const m = byKey.get((f.paid_at ? isoDay(new Date(f.paid_at)) : f.date_emission).slice(0, 7));
        if (m) m.recu += f.total_ttc;
      }
      for (const p of paiements.data ?? []) {
        const m = byKey.get(p.date_paiement.slice(0, 7));
        if (m) m.depense += p.montant_cents;
      }
      const first = list.findIndex(m => m.recu || m.depense);
      setMonths(first < 0 ? list : list.slice(first));
    });
  }, [version]);

  if (error) return <p className="text-sm text-red-700">{error}</p>;
  if (!months) return <div className="h-64 animate-pulse rounded-xl bg-slate-100" />;
  const current = months[months.length - 1];
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <h2 className="text-sm font-semibold text-slate-900">Encaissements clients et dépenses pro par mois</h2>
      <p className="mb-2 text-xs text-slate-500">Ce mois : {euros(current.recu)} encaissés, {euros(current.depense)} dépensés.</p>
      <SeriesChart kind="bar" fmt="eur" series={[
        { label: 'Encaissé', color: '#171717', points: months.map(m => ({ x: m.label, y: m.recu })) },
        { label: 'Dépenses', color: '#9b9b9b', points: months.map(m => ({ x: m.label, y: m.depense })) },
      ]} />
    </section>
  );
}
