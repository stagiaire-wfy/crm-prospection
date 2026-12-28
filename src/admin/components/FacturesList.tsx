import { ENTITIES } from '../lib/finance';
import { BellPlus, ExternalLink } from 'lucide-react';
import { dateFr, euros, isDue, isLate, type FactureRow } from '../lib/suivi';

const state = (f: FactureRow) =>
  isLate(f) ? { label: 'En retard', dot: 'bg-red-500' }
    : isDue(f) ? { label: 'À encaisser', dot: 'bg-amber-500' }
      : f.statut === 'payee' ? { label: 'Payée', dot: 'bg-emerald-500' }
        : f.statut === 'annulee' ? { label: 'Annulée', dot: 'bg-slate-300' }
          : { label: 'Brouillon', dot: 'bg-slate-300' };

export default function FacturesList({ factures, clientLabel, onRelance, onOpenClient }: {
  factures: FactureRow[]; clientLabel?: (id: string) => string;
  onRelance: (f: FactureRow) => void; onOpenClient?: (id: string) => void;
}) {
  if (!factures.length) return <p className="rounded-xl border border-slate-200 bg-white px-6 py-10 text-center text-sm text-slate-400">Aucune facture.</p>;
  return (
    <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
      {factures.map(f => {
        const s = state(f);
        return (
          <li key={f.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-sm hover:bg-slate-50">
            <div className="min-w-0 flex-1 basis-48">
              {clientLabel && <button type="button" onClick={() => onOpenClient?.(f.client_id)} className="block max-w-full truncate font-medium text-slate-900 hover:underline">{clientLabel(f.client_id)}</button>}
              <p className="truncate text-slate-500">{f.numero} · {ENTITIES[f.legal_entity]}{f.objet ? ` · ${f.objet}` : ''}</p>
            </div>
            <span className="w-28 text-slate-500">{dateFr(f.date_emission)}</span>
            <span className="inline-flex w-28 items-center gap-1.5 text-slate-700"><span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />{s.label}</span>
            <span className="w-28 text-right tabular-nums">
              <span className={f.statut === 'annulee' ? 'text-slate-400 line-through' : 'font-medium text-slate-900'}>{euros(f.total_ttc)}</span>
              {f.avoir_ttc > 0 && <span className="block text-xs text-slate-400">avoir {euros(f.avoir_ttc)}</span>}
            </span>
            <span className="flex w-16 justify-end gap-1">
              {isDue(f) && <button type="button" onClick={() => onRelance(f)} title="Prévoir une relance" aria-label={`Prévoir une relance pour ${f.numero} · ${ENTITIES[f.legal_entity]}`} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-200"><BellPlus className="h-4 w-4" /></button>}
              {f.qonto_url && <a href={f.qonto_url} target="_blank" rel="noopener noreferrer" title="Voir dans Qonto" aria-label={`Voir ${f.numero} · ${ENTITIES[f.legal_entity]} dans Qonto`} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-200"><ExternalLink className="h-4 w-4" /></a>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
