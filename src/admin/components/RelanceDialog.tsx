import { FormEvent, useState } from 'react';
import { X } from 'lucide-react';
import { addDays, isoDay, planRelance } from '../lib/suivi';

export type RelanceTarget = { clientId?: string; note?: string; type?: 'client' | 'facture' | 'devis'; documentId?: string };

const field = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:outline-none';

export default function RelanceDialog({ target, clients, onClose, onSaved }: {
  target: RelanceTarget; clients?: { id: string; label: string }[]; onClose: () => void; onSaved: () => void;
}) {
  const [clientId, setClientId] = useState(target.clientId ?? '');
  const [date, setDate] = useState(addDays(3));
  const [note, setNote] = useState(target.note ?? '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await planRelance({ clientId, date, note, type: target.type, documentId: target.documentId });
      onSaved();
    } catch (err) {
      setError((err as Error).message);
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4" onClick={onClose}>
      <form onSubmit={submit} onClick={e => e.stopPropagation()} role="dialog" aria-label="Prévoir une relance" className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">Prévoir une relance</h2>
          <button type="button" onClick={onClose} aria-label="Fermer" className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button>
        </div>
        {!target.clientId && (
          <select required value={clientId} onChange={e => setClientId(e.target.value)} aria-label="Client" className={field}>
            <option value="">Choisir un client…</option>
            {clients?.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        )}
        <div>
          <div className="mb-2 flex flex-wrap gap-1.5">
            {([['Demain', 1], ['3 jours', 3], ['1 semaine', 7], ['2 semaines', 14], ['1 mois', 30]] as const).map(([label, days]) => (
              <button key={days} type="button" onClick={() => setDate(addDays(days))} className={`rounded-full border px-3 py-1 text-xs ${date === addDays(days) ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>{label}</button>
            ))}
          </div>
          <input type="date" required min={isoDay()} value={date} onChange={e => setDate(e.target.value)} aria-label="Date de relance" className={field} />
        </div>
        <textarea required rows={3} value={note} onChange={e => setNote(e.target.value)} placeholder="Que faut-il faire ?" aria-label="Note" className={field} />
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button disabled={saving} className="w-full rounded-lg bg-slate-900 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50">{saving ? 'Enregistrement…' : 'Planifier'}</button>
      </form>
    </div>
  );
}
