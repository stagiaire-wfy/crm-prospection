import { useCallback, useEffect, useState } from 'react';
import FacturesList from './FacturesList';
import RelanceDialog, { type RelanceTarget } from './RelanceDialog';
import { loadSuivi, type FactureRow } from '../lib/suivi';

export function FacturesTab({ clientId }: { clientId: string }) {
  const [items, setItems] = useState<FactureRow[] | null>(null);
  const [error, setError] = useState('');
  const [relance, setRelance] = useState<RelanceTarget | null>(null);
  const load = useCallback(() => loadSuivi().then(d => setItems(d.factures.filter(f => f.client_id === clientId))).catch(e => setError((e as Error).message)), [clientId]);
  useEffect(() => { void load(); }, [load]);

  if (error) return <p className="text-sm text-red-700">{error}</p>;
  if (!items) return <div className="h-32 animate-pulse rounded-xl bg-slate-100" />;
  return (
    <>
      <FacturesList factures={items} onRelance={f => setRelance({ clientId, type: 'facture', documentId: f.id, note: `Relancer ${f.numero}` })} />
      {relance && <RelanceDialog target={relance} onClose={() => setRelance(null)} onSaved={() => setRelance(null)} />}
    </>
  );
}
