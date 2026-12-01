import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import PageHeader from '../ui/PageHeader';
import InboundPanel, { InboundRow } from './InboundPanel';
import { Stat, Panel, Empty, Select, TextInput, Th, Td, pct } from './kit';

type Row = InboundRow & { origine: 'inbound' | 'outbound' };
const STATUTS = ['Nouveau', 'En cours', 'Converti', 'Perdu'];

export default function Acquisition() {
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const { data, error: e } = await supabase.from('contacts').select('id, prenom, nom, entreprise, email, telephone, tags, statut, origine, canal, created_at').order('created_at', { ascending: false }).limit(5000);
    if (e) setError(e.message); else setRows((data ?? []) as Row[]);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const group = (origine: 'inbound' | 'outbound') => {
    const r = rows.filter(x => x.origine === origine);
    const conv = r.filter(x => x.statut === 'Converti').length;
    return { total: r.length, conv, rate: r.length ? (conv / r.length) * 100 : 0, byStatut: STATUTS.map(s => r.filter(x => x.statut === s).length) };
  };
  const inb = useMemo(() => group('inbound'), [rows]); // eslint-disable-line react-hooks/exhaustive-deps
  const out = useMemo(() => group('outbound'), [rows]); // eslint-disable-line react-hooks/exhaustive-deps
  const canaux = useMemo(() => {
    const m = new Map<string, { total: number; conv: number }>();
    rows.forEach(r => { const k = r.canal?.trim() || 'Non renseigné'; const v = m.get(k) ?? { total: 0, conv: 0 }; v.total++; if (r.statut === 'Converti') v.conv++; m.set(k, v); });
    return [...m.entries()].sort((a, b) => b[1].total - a[1].total).slice(0, 8);
  }, [rows]);

  const update = async (id: string, patch: Partial<Pick<Row, 'origine' | 'canal'>>) => {
    setRows(rs => rs.map(r => (r.id === id ? { ...r, ...patch } : r)));
    const { error: e } = await supabase.from('contacts').update(patch).eq('id', id);
    if (e) { setError(e.message); void load(); }
  };

  const Funnel = ({ title, g }: { title: string; g: ReturnType<typeof group> }) => (
    <Panel title={title}>
      <div className="space-y-3 p-5">
        <div className="flex items-baseline justify-between"><span className="text-2xl font-semibold tracking-tight">{g.total}</span><span className="text-sm text-slate-500">{pct(g.rate)} de conversion</span></div>
        {STATUTS.map((s, i) => (
          <div key={s}>
            <div className="mb-1 flex justify-between text-xs text-slate-500"><span>{s}</span><span>{g.byStatut[i]}</span></div>
            <div className="h-1.5 rounded-full bg-slate-100"><div className="h-1.5 rounded-full bg-blue-500" style={{ width: `${g.total ? (g.byStatut[i] / g.total) * 100 : 0}%` }} /></div>
          </div>
        ))}
      </div>
    </Panel>
  );

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Acquisition" subtitle="D'où viennent vos prospects : outbound (vous les contactez) ou inbound (ils vous contactent), et ce que chaque canal rapporte." />
      {error && <p className="mb-4 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Contacts" value={rows.length} /><Stat label="Outbound" value={out.total} hint={`${pct(out.rate)} convertis`} /><Stat label="Inbound" value={inb.total} hint={`${pct(inb.rate)} convertis`} /><Stat label="Convertis" value={out.conv + inb.conv} />
      </div>
      <div className="mb-5 grid gap-4 lg:grid-cols-2"><Funnel title="Outbound" g={out} /><Funnel title="Inbound" g={inb} /></div>
      <InboundPanel rows={rows.filter(r => r.origine === 'inbound')} onSynced={load} />
      <div className="mb-5">
        <Panel title="Canaux">
          {canaux.length === 0 ? <Empty>Aucune donnée.</Empty> : (
            <table className="min-w-full divide-y divide-slate-100"><thead className="bg-slate-50"><tr><Th>Canal</Th><Th right>Contacts</Th><Th right>Convertis</Th><Th right>Taux</Th></tr></thead>
              <tbody className="divide-y divide-slate-100">{canaux.map(([k, v]) => <tr key={k}><Td>{k}</Td><Td right>{v.total}</Td><Td right>{v.conv}</Td><Td right>{pct(v.total ? (v.conv / v.total) * 100 : 0)}</Td></tr>)}</tbody></table>
          )}
        </Panel>
      </div>
      <Panel title="Classer les derniers contacts">
        <div className="overflow-x-auto"><table className="min-w-full divide-y divide-slate-100">
          <thead className="bg-slate-50"><tr><Th>Contact</Th><Th>Statut</Th><Th>Origine</Th><Th>Canal</Th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {rows.slice(0, 40).map(r => (
              <tr key={r.id}>
                <Td>{r.prenom} {r.nom}<span className="block text-xs text-slate-400">{r.entreprise}</span></Td><Td muted>{r.statut}</Td>
                <Td><Select value={r.origine} onChange={e => void update(r.id, { origine: e.target.value as Row['origine'] })} className="!w-32 !py-1"><option value="outbound">Outbound</option><option value="inbound">Inbound</option></Select></Td>
                <Td><TextInput defaultValue={r.canal ?? ''} placeholder="Appel, Instagram, site web…" onBlur={e => { if ((r.canal ?? '') !== e.target.value) void update(r.id, { canal: e.target.value || null }); }} className="!py-1" /></Td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </Panel>
    </div>
  );
}
