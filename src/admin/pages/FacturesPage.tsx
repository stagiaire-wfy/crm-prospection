import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ExternalLink, Search } from 'lucide-react';
import { EntityFilter } from '../components/EntityFilter';
import type { Scope } from '../lib/finance';
import PageHeader from '../../ui/PageHeader';
import FacturesList from '../components/FacturesList';
import RelanceDialog, { type RelanceTarget } from '../components/RelanceDialog';
import { QONTO_APP, clientName, euros, isDue, isLate, loadSuivi, type FactureRow, type Suivi } from '../lib/suivi';

const FILTERS: [string, string, (f: FactureRow) => boolean][] = [
  ['all', 'Toutes', () => true],
  ['due', 'À encaisser', isDue],
  ['late', 'En retard', f => isLate(f)],
  ['paid', 'Payées', f => f.statut === 'payee'],
  ['canceled', 'Annulées', f => f.statut === 'annulee'],
];

export function FacturesPage() {
  const navigate = useNavigate();
  const [scope,setScope]=useState<Scope>('all');
  const [data, setData] = useState<Suivi | null>(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [relance, setRelance] = useState<RelanceTarget | null>(null);
  const load = useCallback(() => loadSuivi().then(setData).catch(e => setError((e as Error).message)), []);
  useEffect(() => { void load(); }, [load]);

  if (!data) return error ? <p className="text-sm text-red-700">{error}</p> : <div className="h-64 animate-pulse rounded-xl bg-slate-100" />;

  const label = (id: string) => clientName(data.clients.get(id));
  const q = search.trim().toLowerCase();
  const match = FILTERS.find(f => f[0] === filter)![2];
  const scoped=data.factures.filter(f=>scope==='all'||f.legal_entity===scope);
  const shown = scoped.filter(f => match(f) && (!q || `${f.numero} ${f.objet ?? ''} ${label(f.client_id)}`.toLowerCase().includes(q)));

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <EntityFilter value={scope} onChange={setScope}/>
      <PageHeader
        title="Factures"
        subtitle={`${shown.length} facture(s) · ${euros(shown.filter(f => f.statut !== 'annulee').reduce((s, f) => s + f.total_ttc, 0))}`}
        actions={<a href={QONTO_APP} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800"><ExternalLink className="h-4 w-4" />Créer dans Qonto</a>}
      />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map(([id, name, fn]) => (
            <button key={id} type="button" onClick={() => setFilter(id)} aria-pressed={filter === id} className={`rounded-full border px-3 py-1 text-xs ${filter === id ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>{name} {scoped.filter(fn).length}</button>
          ))}
        </div>
        <div className="relative sm:w-64">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Rechercher…" aria-label="Rechercher une facture" className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-slate-900 focus:outline-none" />
        </div>
      </div>
      <FacturesList factures={shown} clientLabel={label} onOpenClient={id => navigate(`/clients/${id}`)} onRelance={f => setRelance({ clientId: f.client_id, type: 'facture', documentId: f.id, note: `Relancer ${f.numero}` })} />
      {relance && <RelanceDialog target={relance} onClose={() => setRelance(null)} onSaved={() => { setRelance(null); void load(); }} />}
    </div>
  );
}
