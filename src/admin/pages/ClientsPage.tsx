// @ts-nocheck -- code importé de Crm-wfy, typage à nettoyer progressivement
import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Plus, Search, Trash2, Users } from 'lucide-react';
import DeleteClientDialog, { type ClientRef } from '../components/DeleteClientDialog';
import { supabase } from '../lib/supabase';
import PageHeader from '../../ui/PageHeader';
import InfoTip from '../../ui/InfoTip';
import { getClientStatusLabel, formatPrenom, formatNom } from '../utils/format';
import { formuleOf, loadRecurring, offerName, type Recurring } from '../lib/formule';
import { euros, isDue } from '../lib/suivi';
import { useBrand } from '../../contexts/BrandContext';

const PAGE_SIZE = 10;

type Client = { id: string; prenom: string; nom: string; entreprise: string | null; email: string; telephone: string | null; statut: string; created_at: string };

const STATUTS: { id: string; label: string }[] = [
  { id: 'all', label: 'Tous' }, { id: 'client', label: 'Clients' }, { id: 'en_negociation', label: 'En négociation' }, { id: 'prospect', label: 'Prospects' }, { id: 'resilie', label: 'Résiliés' },
];
const PILL: Record<string, string> = { client: 'bg-emerald-50 text-emerald-700', en_negociation: 'bg-amber-50 text-amber-700', prospect: 'bg-slate-100 text-slate-600', resilie: 'bg-red-50 text-red-700' };

export const ClientsPage: React.FC = () => {
  const navigate = useNavigate();
  const { brand } = useBrand();
  const offer = offerName(brand.code);
  const [recurring, setRecurring] = useState<Map<string, Recurring>>(new Map());
  const [formule, setFormule] = useState<'all' | 'recurrent' | 'oneshot'>('all');
  const [clients, setClients] = useState<Client[]>([]);
  const [search, setSearch] = useState('');
  const [statut, setStatut] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [toDelete, setToDelete] = useState<ClientRef[] | null>(null);

  const [money, setMoney] = useState<Map<string, { paye: number; du: number }>>(new Map());

  const load = async () => {
      const inv = await supabase.from('factures').select('client_id, statut, total_ttc');
      if (inv.error) setError(inv.error.message);
      const totals = new Map<string, { paye: number; du: number }>();
      for (const f of (inv.data ?? []) as any[]) {
        const t = totals.get(f.client_id) ?? { paye: 0, du: 0 };
        if (f.statut === 'payee') t.paye += f.total_ttc; else if (isDue(f)) t.du += f.total_ttc;
        totals.set(f.client_id, t);
      }
      setMoney(totals);
      const { data, error: e } = await supabase.from('clients').select('id, prenom, nom, entreprise, email, telephone, statut, created_at').order('nom', { ascending: true });
      if (e) setError(e.message); else setClients((data ?? []) as Client[]);
      try { setRecurring(await loadRecurring()); } catch (err) { setError((err as Error).message); }
      setLoading(false);
  };
  useEffect(() => { void load(); }, []);

  const label = (c: Client) => `${formatPrenom(c.prenom)} ${formatNom(c.nom)}${c.entreprise ? ` · ${c.entreprise}` : ''}`;
  useEffect(() => { setPage(1); }, [search, statut, formule]);
  const counts = useMemo(() => Object.fromEntries(STATUTS.map(s => [s.id, s.id === 'all' ? clients.length : clients.filter(c => c.statut === s.id).length])), [clients]);
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clients.filter(c => (statut === 'all' || c.statut === statut) && (formule === 'all' || formuleOf(c.statut, recurring.get(c.id)) === formule) && (!q || [c.prenom, c.nom, c.email, c.entreprise, c.telephone].some(v => (v ?? '').toLowerCase().includes(q))));
  }, [clients, search, statut, formule, recurring]);
  const nb = (f: 'recurrent' | 'oneshot') => clients.filter(c => formuleOf(c.statut, recurring.get(c.id)) === f).length;
  const mrr = clients.reduce((s, c) => s + (recurring.get(c.id)?.montant ?? 0), 0) / 100;
  const pageCount = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const current = Math.min(page, pageCount);
  const visible = shown.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title={<span className="inline-flex items-center gap-2">Clients<InfoTip text="Toutes vos fiches : prospects à convertir, négociations en cours, clients actifs et clients résiliés. Ouvrez une fiche pour retrouver ses devis, factures, abonnements, accès et échanges." /></span>}
        subtitle={`${clients.length} fiche${clients.length > 1 ? 's' : ''} · ${counts.client ?? 0} client${(counts.client ?? 0) > 1 ? 's' : ''} actif${(counts.client ?? 0) > 1 ? 's' : ''}`}
        actions={<button onClick={() => navigate('/clients/new')} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800"><Plus className="h-4 w-4" />Nouveau client</button>}
      />
      {error && <p className="mb-4 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}

      <div className="mb-3 grid gap-3 sm:grid-cols-3">
        {([
          ['all', 'Tous les clients', `${clients.length}`, 'toutes les fiches'],
          ['recurrent', `Récurrents · ${offer}`, `${nb('recurrent')}`, `${mrr.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })} HT par mois`],
          ['oneshot', 'One-shot', `${nb('oneshot')}`, 'création seule, sans abonnement'],
        ] as const).map(([id, title, value, hint]) => (
          <button key={id} onClick={() => setFormule(id)} aria-pressed={formule === id} className={`rounded-xl border bg-white p-4 text-left transition-colors ${formule === id ? 'border-slate-900 ring-1 ring-slate-900' : 'border-slate-200 hover:border-slate-300'}`}>
            <span className="block text-xs text-slate-500">{title}</span><span className="mt-1 block text-2xl font-semibold tracking-tight text-slate-900">{value}</span><span className="block text-xs text-slate-400">{hint}</span>
          </button>
        ))}
      </div>

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {STATUTS.map(s => (
            <button key={s.id} onClick={() => setStatut(s.id)} className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[13px] ${statut === s.id ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>{s.label}<span className={statut === s.id ? 'text-white/60' : 'text-slate-400'}>{counts[s.id] ?? 0}</span></button>
          ))}
        </div>
        <div className="relative w-full lg:w-72">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Rechercher un client…" className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm placeholder:text-slate-400 focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-200" />
        </div>
      </div>

      {picked.size > 0 && (
        <div className="mb-3 flex items-center justify-between rounded-xl border border-slate-900 bg-slate-900 px-4 py-2.5 text-sm text-white">
          <span>{picked.size} sélectionné{picked.size > 1 ? 's' : ''}</span>
          <div className="flex items-center gap-1">
            <button onClick={() => setPicked(new Set())} className="rounded-lg px-3 py-1 text-white/70 hover:text-white">Annuler</button>
            <button onClick={() => setToDelete(clients.filter(c => picked.has(c.id)).map(c => ({ id: c.id, label: label(c) })))} className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1 font-medium hover:bg-red-600"><Trash2 className="h-3.5 w-3.5" />Supprimer</button>
          </div>
        </div>
      )}

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {loading ? <div className="h-48 animate-pulse bg-slate-50" /> : shown.length === 0 ? (
          <div className="px-6 py-16 text-center"><Users className="mx-auto mb-3 h-6 w-6 text-slate-300" /><p className="text-sm font-medium text-slate-700">{clients.length ? 'Aucun client ne correspond' : 'Aucun client pour l\'instant'}</p><p className="mt-1 text-sm text-slate-400">{clients.length ? 'Essayez un autre filtre ou une autre recherche.' : 'Créez votre première fiche avec « Nouveau client ».'}</p></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1040px] text-left text-sm">
              <thead className="bg-slate-50"><tr><th className="w-10 pl-4"><input type="checkbox" aria-label="Tout sélectionner" checked={visible.length > 0 && visible.every(c => picked.has(c.id))} onChange={e => setPicked(p => { const n = new Set(p); visible.forEach(c => (e.target.checked ? n.add(c.id) : n.delete(c.id))); return n; })} className="h-4 w-4 rounded border-slate-300" /></th>{['Prénom', 'Nom', 'Entreprise', 'Contact', 'Statut', 'Formule', 'Encaissé', 'À encaisser'].map(h => <th key={h} className="px-5 py-2.5 text-xs font-medium text-slate-500">{h}</th>)}<th className="w-20" /></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map(c => (
                  <tr key={c.id} onClick={() => navigate(`/clients/${c.id}`)} className={`group cursor-pointer hover:bg-slate-50 ${picked.has(c.id) ? 'bg-slate-50' : ''}`}>
                    <td className="pl-4" onClick={e => e.stopPropagation()}><input type="checkbox" aria-label={`Sélectionner ${label(c)}`} checked={picked.has(c.id)} onChange={e => setPicked(p => { const n = new Set(p); if (e.target.checked) n.add(c.id); else n.delete(c.id); return n; })} className="h-4 w-4 rounded border-slate-300" /></td>
                    <td className="px-5 py-3 font-medium text-slate-900">{formatPrenom(c.prenom)}</td>
                    <td className="px-5 py-3 font-medium text-slate-900">{formatNom(c.nom)}</td>
                    <td className="max-w-[220px] truncate px-5 py-3 text-slate-600">{c.entreprise || '—'}</td>
                    <td className="px-5 py-3"><span className="block truncate text-slate-700">{c.email}</span>{c.telephone && <span className="block text-xs text-slate-400">{c.telephone}</span>}</td>
                    <td className="px-5 py-3"><span className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium ${PILL[c.statut] ?? PILL.prospect}`}>{getClientStatusLabel(c.statut)}</span></td>
                    <td className="whitespace-nowrap px-5 py-3">{formuleOf(c.statut, recurring.get(c.id)) === 'recurrent' ? <span className="inline-flex rounded-md bg-violet-50 px-2 py-0.5 text-xs font-medium text-violet-700">{offer}</span> : formuleOf(c.statut, recurring.get(c.id)) === 'oneshot' ? <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">One-shot</span> : <span className="text-slate-300">—</span>}</td>
                    <td className="whitespace-nowrap px-5 py-3 tabular-nums text-slate-700">{money.get(c.id)?.paye ? euros(money.get(c.id)!.paye) : '—'}</td>
                    <td className="whitespace-nowrap px-5 py-3 font-medium tabular-nums text-slate-900">{money.get(c.id)?.du ? euros(money.get(c.id)!.du) : '—'}</td>
                    <td className="pr-4 text-right"><span className="inline-flex items-center gap-1"><button aria-label={`Supprimer ${label(c)}`} title="Supprimer" onClick={e => { e.stopPropagation(); setToDelete([{ id: c.id, label: label(c) }]); }} className="rounded-md p-1.5 text-slate-300 opacity-0 hover:bg-red-50 hover:text-red-600 group-hover:opacity-100 focus:opacity-100"><Trash2 className="h-4 w-4" /></button><ChevronRight className="h-4 w-4 text-slate-300 group-hover:text-slate-500" /></span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {shown.length > PAGE_SIZE && (
          <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3 text-sm">
            <span className="text-slate-500">{(current - 1) * PAGE_SIZE + 1}–{Math.min(current * PAGE_SIZE, shown.length)} sur {shown.length}</span>
            <div className="flex items-center gap-1">
              <button onClick={() => setPage(current - 1)} disabled={current === 1} aria-label="Page précédente" className="rounded-lg border border-slate-300 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40"><ChevronLeft className="h-4 w-4" /></button>
              <span className="px-2 tabular-nums text-slate-600">Page {current} / {pageCount}</span>
              <button onClick={() => setPage(current + 1)} disabled={current === pageCount} aria-label="Page suivante" className="rounded-lg border border-slate-300 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40"><ChevronRight className="h-4 w-4" /></button>
            </div>
          </div>
        )}
      </section>
      {toDelete && <DeleteClientDialog clients={toDelete} onClose={() => setToDelete(null)} onDeleted={() => { setToDelete(null); setPicked(new Set()); void load(); }} />}
    </div>
  );
};
