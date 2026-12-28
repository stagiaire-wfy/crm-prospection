import type { Entity, Scope } from '../lib/finance';
import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { ServiceLogo } from '../../components/ServiceLogo';
import { detectService } from '../../lib/services';
import { dateFr, euros } from '../lib/suivi';

export type Paiement = { id: string; legal_entity: Entity; date_paiement: string; libelle: string; montant_cents: number; nature: string };

/** Regroupe les libellés d'un même service (« ANTHROPIC* CLAUDE SUB », « OpenAI »…). */
export const fournisseurDe = (libelle: string) => detectService(libelle)?.name ?? libelle.trim();
const memeFournisseur = (a: string, b: string) => fournisseurDe(a).toLowerCase() === fournisseurDe(b).toLowerCase();
const total = (rows: Paiement[]) => euros(rows.reduce((s, r) => s + r.montant_cents, 0));
const groupBy = (rows: Paiement[], length: number) => {
  const map = new Map<string, Paiement[]>();
  for (const r of rows) map.set(r.date_paiement.slice(0, length), [...(map.get(r.date_paiement.slice(0, length)) ?? []), r]);
  return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0]));
};

// Tous les paiements d'un fournisseur, par année puis par mois.
export default function FournisseurDialog({ libelle, onClose, scope='all' }: { libelle: string; onClose: () => void; scope?: Scope }) {
  const [rows, setRows] = useState<Paiement[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    supabase.from('qonto_transactions').select('id, legal_entity, date_paiement, libelle, montant_cents, nature').eq('side','debit').in('legal_entity',scope==='all'?['webfityou','digital-ia']:[scope]).order('date_paiement', { ascending: false }).limit(1000)
      .then(({ data, error: e }) => { if (e) setError(e.message); else setRows(((data ?? []) as Paiement[]).filter(r => memeFournisseur(r.libelle, libelle))); });
  }, [libelle,scope]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const name = fournisseurDe(libelle);
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/30" onClick={onClose}>
      <div role="dialog" aria-label={`Paiements ${name}`} onClick={e => e.stopPropagation()} className="flex h-full w-full max-w-md flex-col bg-white shadow-xl">
        <div className="flex items-center gap-3 border-b border-slate-200 px-5 py-4">
          <ServiceLogo service={detectService(libelle)} label={name} />
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-base font-semibold text-slate-900">{name}</h2>
            {rows && <p className="text-sm text-slate-500">{rows.length} paiement(s) · {total(rows)}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Fermer" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button>
        </div>
        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-4">
          {error && <p className="text-sm text-red-700">{error}</p>}
          {!rows && !error && <div className="h-40 animate-pulse rounded-xl bg-slate-100" />}
          {rows?.length === 0 && <p className="text-sm text-slate-400">Aucun paiement Qonto pour ce fournisseur.</p>}
          {rows && groupBy(rows, 4).map(([year, inYear]) => (
            <section key={year} className="space-y-3">
              <h3 className="flex justify-between text-sm font-semibold text-slate-900"><span>{year}</span><span className="tabular-nums">{total(inYear)}</span></h3>
              {groupBy(inYear, 7).map(([month, inMonth]) => (
                <div key={month} className="overflow-hidden rounded-xl border border-slate-200">
                  <p className="flex justify-between bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600"><span className="capitalize">{new Date(`${month}-15`).toLocaleDateString('fr-FR', { month: 'long' })}</span><span className="tabular-nums">{total(inMonth)}</span></p>
                  <ul className="divide-y divide-slate-100">
                    {inMonth.map(r => (
                      <li key={r.id} className="flex justify-between gap-3 px-3 py-2 text-sm">
                        <span className="min-w-0 truncate text-slate-500">{dateFr(r.date_paiement)}{r.nature !== 'pro' && ` · ${r.nature === 'perso' ? 'personnel' : r.nature === 'remuneration' ? 'rémunération' : 'à classer'}`}</span>
                        <span className="tabular-nums text-slate-900">{euros(r.montant_cents)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
