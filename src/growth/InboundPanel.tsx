import { useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { call } from '../components/mail/api';
import { Stat, Panel, Empty, TextInput, Th, Td, btn, pct } from './kit';

export type InboundRow = {
  id: string; prenom: string; nom: string; entreprise: string; email: string | null; telephone: string | null;
  statut: string; canal: string | null; tags: string[] | null; created_at: string;
};
type SyncResult = { folders: string[]; mails: number; read: number; pending: number; people: number; created: number; updated: number; unchanged: number; ignored: string[]; errors: string[] };

// Mêmes libellés que ceux posés en étiquette par la synchronisation (fonction mailbox).
const TYPES = ['Audit rapide', 'Audit gratuit', 'Demande de devis', 'Formulaire projet', 'Email direct'];

const monthKey = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
const monthName = (key: string) => new Date(`${key}-15T12:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`;

function Bars({ items, total }: { items: [string, number][]; total: number }) {
  if (!items.length) return <Empty>Aucune donnée.</Empty>;
  const max = Math.max(...items.map(i => i[1]));
  return (
    <div className="space-y-3 p-5">
      {items.map(([label, value]) => (
        <div key={label}>
          <div className="mb-1 flex justify-between text-xs text-slate-500"><span className="capitalize">{label}</span><span>{value} · {pct(total ? (value / total) * 100 : 0)}</span></div>
          <div className="h-1.5 rounded-full bg-slate-100"><div className="h-1.5 rounded-full bg-blue-500" style={{ width: `${(value / max) * 100}%` }} /></div>
        </div>
      ))}
    </div>
  );
}

export default function InboundPanel({ rows, onSynced }: { rows: InboundRow[]; onSynced: () => Promise<void> }) {
  const [syncing, setSyncing] = useState(false);
  const [result, setResult] = useState<SyncResult | null>(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  const sync = async () => {
    setSyncing(true); setError(''); setResult(null);
    const r = await call<SyncResult>({ action: 'inbound_sync' });
    if (r.error) setError(r.error); else { setResult(r); await onSynced(); }
    setSyncing(false);
  };

  const now = new Date();
  const thisMonth = rows.filter(r => monthKey(r.created_at) === monthKey(now.toISOString())).length;
  const last30 = rows.filter(r => now.getTime() - new Date(r.created_at).getTime() < 30 * 86_400_000).length;
  const converted = rows.filter(r => r.statut === 'Converti').length;

  const months = useMemo(() => {
    const count = new Map<string, number>();
    rows.forEach(r => count.set(monthKey(r.created_at), (count.get(monthKey(r.created_at)) ?? 0) + 1));
    return [...count.entries()].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 6).map(([k, v]) => [monthName(k), v] as [string, number]);
  }, [rows]);
  // Une personne peut avoir fait plusieurs demandes : elle compte dans chaque type.
  const types = useMemo(() => TYPES.map(t => [t, rows.filter(r => r.tags?.includes(t)).length] as [string, number]).filter(t => t[1] > 0), [rows]);

  const query = search.trim().toLowerCase();
  const visible = rows.filter(r => !query || `${r.prenom} ${r.nom} ${r.entreprise} ${r.email} ${r.telephone}`.toLowerCase().includes(query));

  return (
    <section className="mb-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Inbound : ils vous ont contacté</h2>
          <p className="text-sm text-slate-500">Importés du dossier Gmail « 5- Prospect/3) Chat GPT Ads » (formulaires de votre site).</p>
        </div>
        <button type="button" onClick={() => void sync()} disabled={syncing} className={btn}>
          <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />{syncing ? 'Lecture des mails…' : 'Actualiser depuis Gmail'}
        </button>
      </div>

      {error && <p role="alert" className="mb-3 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">{error === 'Action inconnue.' ? "La fonction « mailbox » en ligne n'est pas à jour : déployez-la, puis réessayez." : error}</p>}
      {result && (
        <div role="status" className="mb-3 rounded-lg bg-slate-100 px-4 py-2.5 text-sm text-slate-700">
          <p><strong className="font-semibold">{plural(result.mails, 'mail')} dans le dossier, {result.read} nouveau{result.read > 1 ? 'x' : ''} lu{result.read > 1 ? 's' : ''}</strong> : {plural(result.created, 'contact')} ajouté{result.created > 1 ? 's' : ''}, {result.updated} mis à jour, {result.unchanged} déjà à jour.</p>
          {result.pending > 0 && <p className="mt-1 font-medium text-amber-700">{plural(result.pending, 'mail')} reste{result.pending > 1 ? 'nt' : ''} à lire : cliquez à nouveau dans une minute.</p>}
          {result.ignored.length > 0 && <details className="mt-1"><summary className="cursor-pointer text-slate-500">{plural(result.ignored.length, 'mail')} sans coordonnées exploitables</summary><ul className="mt-1 list-disc pl-5 text-slate-500">{result.ignored.map((s, i) => <li key={i}>{s}</li>)}</ul></details>}
          {result.errors.length > 0 && <ul className="mt-1 list-disc pl-5 text-red-700">{result.errors.map((s, i) => <li key={i}>{s}</li>)}</ul>}
        </div>
      )}

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Prospects inbound" value={rows.length} />
        <Stat label="Ce mois-ci" value={thisMonth} />
        <Stat label="30 derniers jours" value={last30} />
        <Stat label="À traiter" value={rows.filter(r => r.statut === 'Nouveau').length} hint="statut « Nouveau »" />
        <Stat label="Convertis" value={converted} hint={pct(rows.length ? (converted / rows.length) * 100 : 0)} />
      </div>
      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        <Panel title="Arrivées par mois"><Bars items={months} total={rows.length} /></Panel>
        <Panel title="Type de demande"><Bars items={types} total={rows.length} /></Panel>
      </div>

      <Panel title={`Les personnes (${visible.length})`} action={<TextInput value={search} onChange={e => setSearch(e.target.value)} placeholder="Rechercher un nom…" aria-label="Rechercher un nom" className="!w-52 !py-1" />}>
        {visible.length === 0 ? <Empty>{rows.length ? 'Aucun résultat.' : 'Aucun prospect inbound. Cliquez sur « Actualiser depuis Gmail ».'}</Empty> : (
          <div className="max-h-[28rem] overflow-auto">
            <table className="min-w-full divide-y divide-slate-100">
              <thead className="sticky top-0 bg-slate-50"><tr><Th>Nom</Th><Th>Coordonnées</Th><Th>Demande</Th><Th>Arrivée</Th><Th>Statut</Th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map(r => (
                  <tr key={r.id}>
                    <Td>{r.prenom} {r.nom}<span className="block text-xs text-slate-400">{r.entreprise}</span></Td>
                    <Td>{r.email && <a href={`mailto:${r.email}`} className="block hover:underline">{r.email}</a>}{r.telephone && <a href={`tel:${r.telephone.replace(/\s/g, '')}`} className="block text-xs text-slate-500 hover:underline">{r.telephone}</a>}</Td>
                    <Td muted>{TYPES.filter(t => r.tags?.includes(t)).join(', ') || r.canal || '—'}</Td>
                    <Td muted>{new Date(r.created_at).toLocaleDateString('fr-FR')}</Td>
                    <Td muted>{r.statut}</Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </section>
  );
}
