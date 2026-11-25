// @ts-nocheck -- code importé de Crm-wfy, typage à nettoyer progressivement
import React, { useEffect, useState } from 'react';
import { AlertTriangle, Loader2, X } from 'lucide-react';
import { supabase } from '../lib/supabase';

export type ClientRef = { id: string; label: string };
const LINKED: { table: string; label: string; heavy?: boolean }[] = [
  { table: 'devis', label: 'devis', heavy: true }, { table: 'factures', label: 'factures', heavy: true }, { table: 'contrats', label: 'contrats', heavy: true },
  { table: 'abonnements', label: 'abonnements', heavy: true }, { table: 'client_credentials', label: 'accès et clés' }, { table: 'echanges', label: 'échanges' },
  { table: 'client_todos', label: 'tâches' }, { table: 'cahiers_des_charges', label: 'cahiers des charges' },
];

// Confirmation de suppression d'un ou plusieurs clients : montre ce qui disparaît avec eux.
export default function DeleteClientDialog({ clients, onClose, onDeleted }: { clients: ClientRef[]; onClose: () => void; onDeleted: () => void }) {
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ids = clients.map(c => c.id);

  useEffect(() => {
    (async () => {
      const entries = await Promise.all(LINKED.map(async l => {
        const { count } = await supabase.from(l.table).select('*', { count: 'exact', head: true }).in('client_id', ids);
        return [l.table, count ?? 0] as const;
      }));
      setCounts(Object.fromEntries(entries));
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const linked = counts ? LINKED.filter(l => counts[l.table] > 0) : [];
  const heavy = linked.some(l => l.heavy);
  const canDelete = counts !== null && (!heavy || typed.trim().toUpperCase() === 'SUPPRIMER');

  const remove = async () => {
    setBusy(true); setError('');
    const { error: e } = await supabase.from('clients').delete().in('id', ids);
    setBusy(false);
    if (e) { setError(e.message); return; }
    onDeleted();
  };

  return (
    <div className="fixed inset-0 z-[1300] flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div onClick={e => e.stopPropagation()} className="w-full max-w-md rounded-t-2xl bg-white shadow-xl sm:rounded-xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600"><AlertTriangle className="h-4 w-4" /></span>
            <div><h2 className="text-sm font-semibold text-slate-900">{clients.length > 1 ? `Supprimer ${clients.length} fiches ?` : 'Supprimer cette fiche ?'}</h2>
              <p className="mt-0.5 text-sm text-slate-500">{clients.length > 1 ? 'Cette action est définitive.' : clients[0].label}</p></div>
          </div>
          <button aria-label="Fermer" onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button>
        </div>
        <div className="space-y-4 px-5 py-4 text-sm">
          {clients.length > 1 && <ul className="max-h-28 space-y-0.5 overflow-y-auto rounded-lg bg-slate-50 px-3 py-2 text-slate-700">{clients.map(c => <li key={c.id} className="truncate">{c.label}</li>)}</ul>}
          {counts === null ? <p className="flex items-center gap-2 text-slate-400"><Loader2 className="h-4 w-4 animate-spin" />Vérification des données liées…</p>
            : linked.length === 0 ? <p className="text-slate-600">Aucune donnée liée : seule la fiche sera supprimée.</p>
            : (<div><p className="mb-2 text-slate-700">Seront aussi supprimés définitivement :</p>
                <ul className="grid grid-cols-2 gap-1.5">{linked.map(l => <li key={l.table} className={`rounded-lg px-3 py-1.5 ${l.heavy ? 'bg-red-50 text-red-700' : 'bg-slate-50 text-slate-700'}`}><strong className="font-semibold">{counts[l.table]}</strong> {l.label}</li>)}</ul></div>)}
          {heavy && (
            <div><p className="mb-1.5 text-xs text-slate-500">Des documents commerciaux ou comptables sont concernés. Pour confirmer, tapez <strong className="text-slate-900">SUPPRIMER</strong>.</p>
              <input value={typed} onChange={e => setTyped(e.target.value)} placeholder="SUPPRIMER" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-200" /></div>
          )}
          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-red-700">{error}</p>}
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3">
          <button onClick={onClose} className="rounded-lg px-3.5 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100">Annuler</button>
          <button onClick={() => void remove()} disabled={!canDelete || busy} className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-40">{busy && <Loader2 className="h-4 w-4 animate-spin" />}Supprimer définitivement</button>
        </div>
      </div>
    </div>
  );
}
