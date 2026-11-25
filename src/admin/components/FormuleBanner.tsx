import { useState } from 'react';
import { Check, Repeat, X } from 'lucide-react';
import { activateRecurring, type Formule, type Recurring } from '../lib/formule';

const eur = (cents: number) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(cents / 100);
const input = 'rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-200';

type Props = { clientId: string; offer: string; formule: Formule; sub?: Recurring; onActivated: () => void; onManage: () => void };

export default function FormuleBanner({ clientId, offer, formule, sub, onActivated, onManage }: Props) {
  const [open, setOpen] = useState(false);
  const [montant, setMontant] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (formule === 'recurrent' && sub) {
    return (
      <section className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-violet-200 bg-violet-50 px-5 py-3.5">
        <p className="flex items-center gap-2 text-sm font-semibold text-violet-900"><Repeat className="h-4 w-4" />{offer}<span className="font-normal text-violet-700">{eur(sub.montant)} HT / mois · depuis le {new Date(sub.depuis).toLocaleDateString('fr-FR')}</span></p>
        <p className="flex flex-wrap gap-x-3 text-xs text-violet-800">{['Accompagnement complet', 'Maintenance', 'Référencement'].map(t => <span key={t} className="inline-flex items-center gap-1"><Check className="h-3.5 w-3.5" />{t}</span>)}</p>
        <button onClick={onManage} className="ml-auto text-xs font-medium text-violet-900 underline-offset-2 hover:underline">Gérer l'abonnement</button>
      </section>
    );
  }

  const activate = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = Number(montant.replace(',', '.'));
    if (!Number.isFinite(value) || value <= 0) { setError('Indiquez le montant mensuel HT.'); return; }
    setBusy(true); setError('');
    try { await activateRecurring(clientId, offer, Math.round(value * 100), date); setOpen(false); onActivated(); }
    catch (err) { setError((err as Error).message); }
    setBusy(false);
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white px-5 py-3.5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="text-sm font-semibold text-slate-900">Client one-shot<span className="ml-2 font-normal text-slate-500">Création seule : ni maintenance ni référencement à gérer.</span></p>
        {!open && <button onClick={() => setOpen(true)} className="ml-auto inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800"><Repeat className="h-4 w-4" />Passer en {offer}</button>}
      </div>
      {open && (
        <form onSubmit={activate} className="mt-3 flex flex-wrap items-end gap-3 border-t border-slate-100 pt-3">
          <label className="text-xs font-medium text-slate-600">Montant mensuel HT (€)<input autoFocus inputMode="decimal" value={montant} onChange={e => setMontant(e.target.value)} className={`${input} mt-1 block w-40`} /></label>
          <label className="text-xs font-medium text-slate-600">Depuis le<input type="date" required value={date} onChange={e => setDate(e.target.value)} className={`${input} mt-1 block`} /></label>
          <button type="submit" disabled={busy} className="rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50">{busy ? 'Activation…' : 'Activer'}</button>
          <button type="button" onClick={() => setOpen(false)} aria-label="Annuler" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button>
          {error && <p className="w-full text-sm text-red-600">{error}</p>}
        </form>
      )}
    </section>
  );
}
