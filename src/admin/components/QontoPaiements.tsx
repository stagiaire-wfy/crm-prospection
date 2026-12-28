import type { Scope } from '../lib/finance';
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { ServiceLogo } from '../../components/ServiceLogo';
import { detectService } from '../../lib/services';
import { dateFr, euros } from '../lib/suivi';
import FournisseurDialog, { fournisseurDe, type Paiement } from './FournisseurDialog';

const az = (a: Paiement, b: Paiement) => fournisseurDe(a.libelle).localeCompare(fournisseurDe(b.libelle), 'fr', { sensitivity: 'base' });
const recent = (a: Paiement, b: Paiement) => b.date_paiement.localeCompare(a.date_paiement);
const SORTS: Record<string, [string, (a: Paiement, b: Paiement) => number]> = {
  recent: ['Date : plus récent', recent],
  ancien: ['Date : plus ancien', (a, b) => recent(b, a)],
  az: ['Nom : A → Z', (a, b) => az(a, b) || recent(a, b)],
  za: ['Nom : Z → A', (a, b) => az(b, a) || recent(a, b)],
  cher: ['Montant : décroissant', (a, b) => b.montant_cents - a.montant_cents],
  moins: ['Montant : croissant', (a, b) => a.montant_cents - b.montant_cents],
};

const NATURES: [string, string][] = [['pro', 'Pro'], ['a_classer', 'À classer'], ['perso', 'Personnel'], ['remuneration', 'Rémunération']];

export default function QontoPaiements({scope='all'}: {scope?:Scope}) {
  const [rows, setRows] = useState<Paiement[] | null>(null);
  const [filter, setFilter] = useState('pro');
  const [month, setMonth] = useState('');
  const [error, setError] = useState('');
  const [sort, setSort] = useState('recent');
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState('');

  const load = useCallback(async () => {
    const { data, error: e } = await supabase.from('qonto_transactions').select('id, legal_entity, date_paiement, libelle, montant_cents, nature').eq('side','debit').in('legal_entity',scope==='all'?['webfityou','digital-ia']:[scope]).order('date_paiement', { ascending: false }).limit(1000);
    if (e) setError(e.message); else setRows((data ?? []) as Paiement[]);
  }, [scope]);
  useEffect(() => { void load(); }, [load]);

  const classify = async (p: Paiement, nature: string) => {
    // Le même choix s'applique aux autres paiements du même bénéficiaire encore « à classer ».
    const one = await supabase.from('qonto_transactions').update({ nature }).eq('id', p.id);
    const same = p.nature === 'a_classer' ? await supabase.from('qonto_transactions').update({ nature }).eq('libelle', p.libelle).eq('nature', 'a_classer').eq('side','debit').eq('legal_entity',p.legal_entity) : null;
    const failed = one.error ?? same?.error;
    if (failed) setError(failed.message);
    await load();
  };

  if (!rows) return error ? <p className="text-sm text-red-700">{error}</p> : <div className="h-40 animate-pulse rounded-xl bg-slate-100" />;

  const months = [...new Set(rows.map(r => r.date_paiement.slice(0, 7)))];
  const inMonth = rows.filter(r => !month || r.date_paiement.startsWith(month));
  const q = search.trim().toLowerCase();
  const shown = inMonth.filter(r => r.nature === filter && (!q || `${r.libelle} ${fournisseurDe(r.libelle)}`.toLowerCase().includes(q))).sort(SORTS[sort][1]);

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-slate-900">Paiements Qonto <span className="font-normal text-slate-400">{euros(shown.reduce((s, r) => s + r.montant_cents, 0))}</span></h2>
        <select value={month} onChange={e => setMonth(e.target.value)} aria-label="Mois" className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm">
          <option value="">Tous les mois</option>
          {months.map(m => <option key={m} value={m}>{new Date(`${m}-15`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}</option>)}
        </select>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {NATURES.map(([id, label]) => (
          <button key={id} type="button" onClick={() => setFilter(id)} aria-pressed={filter === id} className={`rounded-full border px-3 py-1 text-xs ${filter === id ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>{label} {inMonth.filter(r => r.nature === id).length}</button>
        ))}
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Rechercher un fournisseur…" aria-label="Rechercher un fournisseur" className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-slate-900 focus:outline-none" />
        <select value={sort} onChange={e => setSort(e.target.value)} aria-label="Trier" className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm">
          {Object.entries(SORTS).map(([id, [label]]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </div>
      {error && <p className="text-sm text-red-700">{error}</p>}
      {shown.length ? (
        <ul className="max-h-96 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 bg-white">
          {shown.map(p => (
            <li key={p.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
              <button type="button" onClick={() => setOpen(p.libelle)} title={`Voir tous les paiements ${fournisseurDe(p.libelle)}`} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                <ServiceLogo service={detectService(p.libelle)} label={p.libelle} />
                <span className="min-w-0"><span className="block truncate font-medium text-slate-900 hover:underline">{p.libelle}</span><span className="block text-xs text-slate-400">{dateFr(p.date_paiement)}</span></span>
              </button>
              <span className="tabular-nums text-slate-900">{euros(p.montant_cents)}</span>
              <select value={p.nature} onChange={e => void classify(p, e.target.value)} aria-label={`Classer ${p.libelle}`} className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-600">
                {NATURES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
            </li>
          ))}
        </ul>
      ) : <p className="rounded-xl border border-slate-200 bg-white px-6 py-8 text-center text-sm text-slate-400">Aucun paiement dans cette catégorie.</p>}
      {open && <FournisseurDialog scope={scope} libelle={open} onClose={() => setOpen('')} />}
    </section>
  );
}
