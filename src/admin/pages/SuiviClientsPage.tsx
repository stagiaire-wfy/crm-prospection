import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BellPlus, Check, ExternalLink, Plus, RefreshCw } from 'lucide-react';
import PageHeader from '../../ui/PageHeader';
import MonthlyChart from '../components/MonthlyChart';
import RelanceDialog, { type RelanceTarget } from '../components/RelanceDialog';
import {
  QONTO_APP, clientName, closeRelance, dateFr, euros, isActionable, isDue, isLate, isRunning, isoDay,
  loadSuivi, pendingBilling, syncQonto, type Suivi, type Todo, type TodoKind,
} from '../lib/suivi';

const KINDS: Record<TodoKind, string> = { retard: 'Impayé', facturer: 'À facturer', relance: 'Relance', devis: 'Devis', echeance: 'Échéance' };

export function SuiviClientsPage() {
  const navigate = useNavigate();
  const [data, setData] = useState<Suivi | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [filter, setFilter] = useState<TodoKind | 'all'>('all');
  const [relance, setRelance] = useState<RelanceTarget | null>(null);

  const load = useCallback(() => loadSuivi().then(setData).catch(e => setError((e as Error).message)), []);
  useEffect(() => { void load(); }, [load]);

  const sync = async () => {
    setSyncing(true); setError(''); setMessage('');
    try {
      const r = await syncQonto();
      setMessage(`Qonto synchronisé : ${r.factures} factures, ${r.devis} devis, ${r.nouveaux_clients} nouveau(x) client(s).` + (r.ignores?.length ? ` Non accessible avec la clé API : ${r.ignores.map(x => (x === 'quotes' ? 'devis' : 'avoirs')).join(', ')}.` : ''));
      await load();
    } catch (e) { setError((e as Error).message); }
    setSyncing(false);
  };

  const done = async (id: string) => {
    try { await closeRelance(id); await load(); } catch (e) { setError((e as Error).message); }
  };

  if (!data) return error ? <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p> : <div className="h-64 animate-pulse rounded-xl bg-slate-100" />;

  const today = isoDay();
  const month = today.slice(0, 7);
  const running = data.abonnements.filter(a => isRunning(a));
  const due = data.factures.filter(isDue);
  const sum = (values: number[]) => values.reduce((s, v) => s + v, 0);
  const stats = [
    ['Revenu mensuel récurrent', euros(sum(running.map(a => a.montant_ht))), `${new Set(running.map(a => a.client_id)).size} clients abonnés`],
    ['Encaissé ce mois', euros(sum(data.factures.filter(f => f.statut === 'payee' && f.paid_at && isoDay(new Date(f.paid_at)).startsWith(month)).map(f => f.total_ttc))), 'factures réglées'],
    ['À encaisser', euros(sum(due.map(f => f.total_ttc))), `${due.length} facture(s)`],
    ['En retard', euros(sum(due.filter(f => isLate(f)).map(f => f.total_ttc))), `${due.filter(f => isLate(f)).length} facture(s)`],
  ];
  const now = data.todos.filter(t => isActionable(t) && (filter === 'all' || t.kind === filter));
  const later = data.todos.filter(t => !isActionable(t) && (filter === 'all' || t.kind === filter));
  const contracts = running.map(a => ({ a, next: pendingBilling(a, data.factures).find(d => d >= today) }))
    .sort((x, y) => y.a.montant_ht - x.a.montant_ht);
  const open = (clientId: string) => navigate(`/clients/${clientId}`);

  const row = (t: Todo) => (
    <li key={t.key} className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-slate-50">
      <span className={`hidden w-20 flex-shrink-0 text-xs font-medium sm:block ${t.kind === 'retard' ? 'text-red-600' : 'text-slate-500'}`}>{KINDS[t.kind]}</span>
      <button type="button" onClick={() => open(t.clientId)} className="min-w-0 flex-1 text-left">
        <span className="block truncate font-medium text-slate-900">{t.title}</span>
        <span className="block truncate text-slate-500">{t.detail} · {dateFr(t.date)}</span>
      </button>
      {t.montant != null && <span className="flex-shrink-0 tabular-nums text-slate-900">{euros(t.montant)}</span>}
      <span className="flex w-16 flex-shrink-0 justify-end gap-1">
        {t.rappelId
          ? <button type="button" onClick={() => void done(t.rappelId!)} title="Marquer comme fait" aria-label="Marquer comme fait" className="rounded-md p-1.5 text-slate-500 hover:bg-slate-200"><Check className="h-4 w-4" /></button>
          : <button type="button" onClick={() => setRelance({ clientId: t.clientId, note: t.detail, type: t.kind === 'retard' ? 'facture' : t.kind === 'devis' ? 'devis' : 'client', documentId: t.documentId })} title="Prévoir une relance" aria-label="Prévoir une relance" className="rounded-md p-1.5 text-slate-500 hover:bg-slate-200"><BellPlus className="h-4 w-4" /></button>}
        {t.url && <a href={t.url} target="_blank" rel="noopener noreferrer" title="Ouvrir dans Qonto" aria-label="Ouvrir dans Qonto" className="rounded-md p-1.5 text-slate-500 hover:bg-slate-200"><ExternalLink className="h-4 w-4" /></a>}
      </span>
    </li>
  );
  const list = (items: Todo[], empty: string) => items.length
    ? <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">{items.map(row)}</ul>
    : <p className="rounded-xl border border-slate-200 bg-white px-6 py-8 text-center text-sm text-slate-400">{empty}</p>;
  const button = 'inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50';

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <PageHeader
        title="Suivi clients"
        subtitle={data.syncedAt ? `Données Qonto du ${new Date(data.syncedAt).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })}` : 'Qonto jamais synchronisé'}
        actions={<>
          <button type="button" onClick={() => void sync()} disabled={syncing} className={button}><RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />Synchroniser</button>
          <a href={QONTO_APP} target="_blank" rel="noopener noreferrer" className={button}><ExternalLink className="h-4 w-4" />Devis / facture dans Qonto</a>
          <button type="button" onClick={() => setRelance({})} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800"><Plus className="h-4 w-4" />Relance</button>
        </>}
      />
      {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {message && <p className="rounded-lg bg-slate-100 px-4 py-3 text-sm text-slate-700">{message}</p>}

      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 lg:grid-cols-4">
        {stats.map(([label, value, hint]) => (
          <div key={label} className="bg-white p-4"><dt className="text-xs text-slate-500">{label}</dt><dd className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">{value}</dd><dd className="text-xs text-slate-400">{hint}</dd></div>
        ))}
      </dl>

      <MonthlyChart key={data.syncedAt ?? "jamais"} />

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900">À faire <span className="text-slate-400">{now.length}</span></h2>
          <div className="flex flex-wrap gap-1.5">
            {(['all', ...Object.keys(KINDS)] as (TodoKind | 'all')[]).map(k => (
              <button key={k} type="button" onClick={() => setFilter(k)} aria-pressed={filter === k} className={`rounded-full border px-3 py-1 text-xs ${filter === k ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>{k === 'all' ? 'Tout' : KINDS[k]}</button>
            ))}
          </div>
        </div>
        {list(now, 'Rien à traiter. Vous êtes à jour.')}
      </section>

      {later.length > 0 && <section className="space-y-3"><h2 className="text-base font-semibold text-slate-900">À venir</h2>{list(later, '')}</section>}

      <section className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900">Abonnements en cours</h2>
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
          {contracts.map(({ a, next }) => (
            <li key={a.id}>
              <button type="button" onClick={() => open(a.client_id)} className="flex w-full flex-wrap items-center gap-x-4 px-4 py-3 text-left text-sm hover:bg-slate-50">
                <span className="min-w-0 flex-1 basis-48"><span className="block truncate font-medium text-slate-900">{clientName(data.clients.get(a.client_id))}</span><span className="block truncate text-slate-500">{a.libelle ?? 'Abonnement'} · depuis le {dateFr(a.date_debut)}</span></span>
                <span className="w-44 text-slate-500">{a.date_fin ? `Jusqu'au ${dateFr(a.date_fin)}` : 'Sans date de fin'}</span>
                <span className="w-44 text-slate-500">{next ? `Facture le ${dateFr(next)}` : a.jour_facturation ? `Facturé le ${a.jour_facturation} du mois` : 'Jour non défini'}</span>
                <span className="w-24 text-right font-medium tabular-nums text-slate-900">{euros(a.montant_ht)}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      {relance && <RelanceDialog target={relance} clients={[...data.clients.values()].map(c => ({ id: c.id, label: clientName(c) })).sort((a, b) => a.label.localeCompare(b.label))} onClose={() => setRelance(null)} onSaved={() => { setRelance(null); void load(); }} />}
    </div>
  );
}
