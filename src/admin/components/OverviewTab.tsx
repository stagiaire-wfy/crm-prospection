import { useCallback, useEffect, useState } from 'react';
import { BellPlus, Check } from 'lucide-react';
import FacturesList from './FacturesList';
import RelanceDialog, { type RelanceTarget } from './RelanceDialog';
import { closeRelance, dateFr, euros, isDue, isRunning, loadSuivi, pendingBilling, isoDay, type Suivi } from '../lib/suivi';

// Où en est ce client : abonnement, montants, relances et dernières factures.
export default function OverviewTab({ clientId, onAllInvoices }: { clientId: string; onAllInvoices: () => void }) {
  const [data, setData] = useState<Suivi | null>(null);
  const [error, setError] = useState('');
  const [relance, setRelance] = useState<RelanceTarget | null>(null);
  const load = useCallback(() => loadSuivi().then(setData).catch(e => setError((e as Error).message)), []);
  useEffect(() => { void load(); }, [load]);

  if (error) return <p className="text-sm text-red-700">{error}</p>;
  if (!data) return <div className="h-32 animate-pulse rounded-xl bg-slate-100" />;

  const factures = data.factures.filter(f => f.client_id === clientId);
  const subs = data.abonnements.filter(a => a.client_id === clientId && isRunning(a));
  const rappels = data.rappels.filter(r => r.client_id === clientId);
  const total = (statut: (f: (typeof factures)[number]) => boolean) => euros(factures.filter(statut).reduce((s, f) => s + f.total_ttc, 0));
  const next = subs.flatMap(a => pendingBilling(a, data.factures)).filter(d => d >= isoDay()).sort()[0];
  const stats = [
    ['Abonnement', subs.length ? `${euros(subs.reduce((s, a) => s + a.montant_ht, 0))} / mois` : 'Aucun'],
    ['Encaissé', total(f => f.statut === 'payee')],
    ['À encaisser', total(isDue)],
    ['Prochaine facture', next ? dateFr(next) : '—'],
  ];

  return (
    <div className="space-y-6">
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 lg:grid-cols-4">
        {stats.map(([label, value]) => <div key={label} className="bg-white p-4"><dt className="text-xs text-slate-500">{label}</dt><dd className="mt-1 text-lg font-semibold text-slate-900">{value}</dd></div>)}
      </dl>
      {subs.map(a => (
        <p key={a.id} className="text-sm text-slate-500">{a.libelle ?? 'Abonnement'} depuis le {dateFr(a.date_debut)}{a.date_fin ? `, jusqu'au ${dateFr(a.date_fin)}` : ', sans date de fin'}.</p>
      ))}
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Relances prévues</h2>
          <button type="button" onClick={() => setRelance({ clientId })} className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-700 hover:text-slate-900"><BellPlus className="h-4 w-4" />Prévoir</button>
        </div>
        {rappels.length ? (
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
            {rappels.map(r => (
              <li key={r.id} className="flex items-center gap-3 px-4 py-3 text-sm">
                <span className="w-28 flex-shrink-0 text-slate-500">{dateFr(r.due_date)}</span><span className="min-w-0 flex-1 text-slate-900">{r.note || 'Relance'}</span>
                <button type="button" onClick={() => closeRelance(r.id).then(load).catch(e => setError(e.message))} aria-label="Marquer comme fait" title="Marquer comme fait" className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100"><Check className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-slate-400">Aucune relance prévue.</p>}
      </section>
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Dernières factures</h2>
          {factures.length > 5 && <button type="button" onClick={onAllInvoices} className="text-sm text-slate-500 hover:text-slate-900">Tout voir ({factures.length})</button>}
        </div>
        <FacturesList factures={factures.slice(0, 5)} onRelance={f => setRelance({ clientId, type: 'facture', documentId: f.id, note: `Relancer ${f.numero}` })} />
      </section>
      {relance && <RelanceDialog target={relance} onClose={() => setRelance(null)} onSaved={() => { setRelance(null); void load(); }} />}
    </div>
  );
}
