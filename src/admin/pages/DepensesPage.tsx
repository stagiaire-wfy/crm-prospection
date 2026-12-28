import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Pencil, Plus, Trash2, X } from 'lucide-react';
import FournisseurDialog from '../components/FournisseurDialog';
import QontoPaiements from '../components/QontoPaiements';
import MonthlyChart from '../components/MonthlyChart';
import { EntityFilter } from '../components/EntityFilter';
import { type Entity, type Scope } from '../lib/finance';
import PageHeader from '../../ui/PageHeader';
import InfoTip from '../../ui/InfoTip';
import { supabase } from '../../lib/supabase';
import { useBrand } from '../../contexts/BrandContext';
import { SeriesChart, Donut } from '../../components/charts';
import { ServiceLogo, ServicePicker } from '../../components/ServiceLogo';
import { detectService, type Service } from '../../lib/services';

type Frequence = 'mensuel' | 'trimestriel' | 'annuel' | 'ponctuel';
type Depense = {
  legal_entity: Entity;
  id: string; libelle: string; categorie: string; fournisseur: string | null; montant: number;
  frequence: Frequence; date_debut: string; date_fin: string | null; notes: string | null;
};

const FREQUENCES: { id: Frequence; label: string; hint: string }[] = [
  { id: 'mensuel', label: 'Mensuel', hint: 'Payé chaque mois' },
  { id: 'trimestriel', label: 'Trimestriel', hint: 'Payé tous les 3 mois' },
  { id: 'annuel', label: 'Annuel', hint: 'Payé une fois par an' },
  { id: 'ponctuel', label: 'Ponctuel', hint: 'Payé une seule fois' },
];
const CATEGORIES = ['Hébergement', 'Base de données', 'Intelligence artificielle', 'Outils & logiciels', 'Publicité', 'Domaines & emails', 'Prestataires', 'Autre'];
const PALETTE = ['#3d55e0', '#7c3aed', '#0891b2', '#ea580c', '#db2777', '#ca8a04', '#475569', '#0d9488', '#dc2626'];
const PAGE_SIZE = 10;

const eur = (v: number, d = 0) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: d }).format(v);
const monthsPerPayment: Record<Frequence, number> = { mensuel: 1, trimestriel: 3, annuel: 12, ponctuel: 0 };
const monthlyEquivalent = (d: Depense) => (d.frequence === 'ponctuel' ? 0 : d.montant / monthsPerPayment[d.frequence]);

// Coût d'une dépense sur un mois donné (« AAAA-MM ») : récurrentes lissées au mois, ponctuelles dans leur mois.
function costInMonth(d: Depense, ym: string) {
  const start = d.date_debut.slice(0, 7);
  const end = d.date_fin ? d.date_fin.slice(0, 7) : '9999-12';
  if (d.frequence === 'ponctuel') return start === ym ? d.montant : 0;
  return ym >= start && ym <= end ? monthlyEquivalent(d) : 0;
}

const emptyForm = { legal_entity: 'digital-ia' as Entity, libelle: '', categorie: 'Outils & logiciels', fournisseur: '', montant: '', frequence: 'mensuel' as Frequence, date_debut: new Date().toISOString().slice(0, 10), date_fin: '', notes: '' };

export function DepensesPage() {
  const { brand } = useBrand();
  const [allRows,setRows]=useState<Depense[]>([]);
  const [scope,setScope]=useState<Scope>('all');
  const rows=useMemo(()=>allRows.filter(x=>scope==='all'||x.legal_entity===scope),[allRows,scope]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<'all' | 'recurrent' | 'ponctuel' | 'arrete'>('all');
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState('recent');
  const [detail, setDetail] = useState('');
  const [editing, setEditing] = useState<Depense | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const load = async () => {
    const { data, error: err } = await supabase.from('depenses').select('*').order('date_debut', { ascending: false });
    if (err) setError(err.message);
    setRows(((data as Depense[]) || []).map(r => ({ ...r, montant: Number(r.montant) })));
    setLoading(false);
  };
  useEffect(() => { void load(); }, []);
  useEffect(() => { setPage(1); }, [filter, sort]);

  const now = new Date();
  const ymNow = now.toISOString().slice(0, 7);
  const year = now.getFullYear();
  const months = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`);

  const isStopped = (d: Depense) => d.frequence !== 'ponctuel' && !!d.date_fin && d.date_fin.slice(0, 7) < ymNow;

  const kpi = useMemo(() => {
    const recurringNow = rows.filter(d => d.frequence !== 'ponctuel' && costInMonth(d, ymNow) > 0).reduce((s, d) => s + monthlyEquivalent(d), 0);
    const oneShotMonth = rows.filter(d => d.frequence === 'ponctuel').reduce((s, d) => s + costInMonth(d, ymNow), 0);
    const perMonth = months.map(m => rows.reduce((s, d) => s + costInMonth(d, m), 0));
    const yearTotal = perMonth.reduce((s, v) => s + v, 0);
    return { recurringNow, oneShotMonth, monthTotal: recurringNow + oneShotMonth, yearTotal, perMonth };
  }, [rows, ymNow]); // eslint-disable-line react-hooks/exhaustive-deps

  const byCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const d of rows) { const t = months.reduce((s, m) => s + costInMonth(d, m), 0); if (t > 0) map.set(d.categorie, (map.get(d.categorie) || 0) + t); }
    return [...map.entries()].sort((a, b) => b[1] - a[1]).map(([label, value], i) => ({ label, value: Math.round(value), color: PALETTE[i % PALETTE.length] }));
  }, [rows]); // eslint-disable-line react-hooks/exhaustive-deps

  const categoryChoices = useMemo(() => Array.from(new Set([...CATEGORIES, ...rows.map(r => r.categorie)])), [rows]);

  const filtered = rows.filter(d => filter === 'all' ? true : filter === 'ponctuel' ? d.frequence === 'ponctuel' : filter === 'arrete' ? isStopped(d) : d.frequence !== 'ponctuel' && !isStopped(d));
  const shown = [...filtered].sort((a, b) =>
    sort === 'az' ? a.libelle.localeCompare(b.libelle, 'fr') : sort === 'za' ? b.libelle.localeCompare(a.libelle, 'fr')
      : sort === 'ancien' ? a.date_debut.localeCompare(b.date_debut) : sort === 'cher' ? b.montant - a.montant
        : sort === 'moins' ? a.montant - b.montant : b.date_debut.localeCompare(a.date_debut));
  const totalPages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const current = Math.min(page, totalPages);
  const visible = shown.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  const openNew = () => { setEditing(null); setForm(emptyForm); setFormError(''); setOpen(true); };
  const openEdit = (d: Depense) => {
    setEditing(d);
    setForm({ legal_entity: d.legal_entity, libelle: d.libelle, categorie: d.categorie, fournisseur: d.fournisseur || '', montant: String(d.montant), frequence: d.frequence, date_debut: d.date_debut, date_fin: d.date_fin || '', notes: d.notes || '' });
    setFormError(''); setOpen(true);
  };

  // Choisir un logo remplit le fournisseur et la catégorie, et le nom s'il est vide.
  const pickService = (s: Service) => setForm(f => ({ ...f, fournisseur: s.name, categorie: s.categorie, libelle: !f.libelle.trim() || f.libelle === f.fournisseur ? s.name : f.libelle }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const montant = Number(form.montant.replace(',', '.'));
    if (!form.libelle.trim()) { setFormError('Donnez un nom à la dépense.'); return; }
    if (!Number.isFinite(montant) || montant < 0) { setFormError('Le montant est invalide.'); return; }
    if (form.date_fin && form.date_fin < form.date_debut) { setFormError("La date de fin précède la date de début."); return; }
    setSaving(true); setFormError('');
    const payload = {
      legal_entity: form.legal_entity,
      libelle: form.libelle.trim(), categorie: form.categorie.trim() || 'Autre', fournisseur: form.fournisseur.trim() || null,
      montant, frequence: form.frequence, date_debut: form.date_debut,
      date_fin: form.frequence === 'ponctuel' ? null : form.date_fin || null, notes: form.notes.trim() || null,
    };
    const { error: err } = editing ? await supabase.from('depenses').update(payload).eq('id', editing.id) : await supabase.from('depenses').insert([payload]);
    setSaving(false);
    if (err) { setFormError(err.message); return; }
    setOpen(false); void load();
  };

  const remove = async (d: Depense) => {
    if (!confirm(`Supprimer la dépense « ${d.libelle} » ?`)) return;
    const { error: err } = await supabase.from('depenses').delete().eq('id', d.id);
    if (err) { setError(err.message); return; }
    void load();
  };

  const stop = async (d: Depense) => {
    const { error: err } = await supabase.from('depenses').update({ date_fin: new Date().toISOString().slice(0, 10) }).eq('id', d.id);
    if (err) { setError(err.message); return; }
    void load();
  };

  const seg = (on: boolean) => `rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${on ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-100'}`;
  const field = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-200';

  if (loading) return <div className="flex h-64 items-center justify-center"><div className="h-8 w-8 animate-spin rounded-full border-4 border-blue-600 border-t-transparent" /></div>;

  return (
    <div className="space-y-5">
      <EntityFilter value={scope} onChange={setScope}/>
      <PageHeader
        title="Dépenses"
        subtitle={<>Ce que coûte <strong className="font-medium text-slate-700">{brand.name}</strong> : outils, abonnements, IA, publicité… Les dépenses sont propres à cette marque.</>}
        actions={<button onClick={openNew} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800"><Plus className="h-4 w-4" />Ajouter une dépense</button>}
      />
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      {brand.code === 'webfityou' && <><MonthlyChart /><QontoPaiements scope={scope} /></>}

      <h2 className="pt-2 text-base font-semibold text-slate-900">Dépenses récurrentes et prévisions</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Coût mensuel récurrent', value: eur(kpi.recurringNow), info: 'Somme des dépenses récurrentes en cours, ramenées au mois : un abonnement annuel de 120 € compte pour 10 € par mois.' },
          { label: 'Ponctuel ce mois', value: eur(kpi.oneShotMonth), info: 'Dépenses payées en une seule fois et datées de ce mois.' },
          { label: 'Total estimé ce mois', value: eur(kpi.monthTotal), info: 'Coût mensuel récurrent + dépenses ponctuelles du mois.' },
          { label: `Estimation ${year}`, value: eur(kpi.yearTotal), info: `Total sur l'année ${year} : mois actifs des dépenses récurrentes + dépenses ponctuelles datées de l'année.` },
        ].map(k => (
          <div key={k.label} className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="flex items-center gap-1.5 text-xs text-slate-500">{k.label}<InfoTip text={k.info} /></p>
            <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{k.value}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-4 lg:col-span-3">
          <p className="mb-1 text-sm font-semibold text-slate-900">Dépenses par mois en {year}</p>
          <SeriesChart kind="bar" fmt="eur" series={[{ label: 'Dépenses', color: '#3d55e0', points: months.map((_m, i) => ({ x: new Date(year, i, 1).toLocaleDateString('fr-FR', { month: 'short' }), y: Math.round(kpi.perMonth[i] * 100) })) }]} />
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 lg:col-span-2">
          <p className="mb-3 text-sm font-semibold text-slate-900">Répartition par catégorie ({year}, en €)</p>
          <Donut slices={byCategory} />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="tablist" aria-label="Filtre" className="flex gap-0.5 rounded-lg border border-slate-200 bg-white p-0.5">
          {([['all', 'Toutes'], ['recurrent', 'Récurrentes'], ['ponctuel', 'Ponctuelles'], ['arrete', 'Arrêtées']] as const).map(([id, label]) => <button key={id} role="tab" aria-selected={filter === id} onClick={() => setFilter(id)} className={seg(filter === id)}>{label}</button>)}
        </div>
        <select value={sort} onChange={e => setSort(e.target.value)} aria-label="Trier les dépenses récurrentes" className="ml-auto rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm">
          <option value="recent">Date : plus récent</option><option value="ancien">Date : plus ancien</option><option value="az">Nom : A → Z</option><option value="za">Nom : Z → A</option><option value="cher">Montant : décroissant</option><option value="moins">Montant : croissant</option>
        </select>
        <p className="text-sm text-slate-500">{shown.length} dépense{shown.length > 1 ? 's' : ''}</p>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium text-slate-500">
              <tr><th className="px-4 py-2.5">Dépense</th><th className="px-4 py-2.5">Catégorie</th><th className="px-4 py-2.5">Fréquence</th><th className="px-4 py-2.5 text-right">Montant</th><th className="px-4 py-2.5 text-right">Par mois</th><th className="px-4 py-2.5">Depuis</th><th className="px-4 py-2.5"><span className="sr-only">Actions</span></th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visible.map(d => {
                const stopped = isStopped(d);
                return (
                  <tr key={d.id} className={`group hover:bg-slate-50 ${stopped ? 'opacity-60' : ''}`}>
                    <td className="px-4 py-3"><button type="button" onClick={() => setDetail(d.fournisseur || d.libelle)} title="Voir les paiements" className="flex items-center gap-2.5 text-left hover:underline"><ServiceLogo service={detectService(d.fournisseur, d.libelle)} label={d.fournisseur || d.libelle} /><div><p className="font-medium text-slate-900">{d.libelle}</p>{d.fournisseur && <p className="text-xs text-slate-400">{d.fournisseur}</p>}</div></button></td>
                    <td className="px-4 py-3"><span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">{d.categorie}</span></td>
                    <td className="px-4 py-3 whitespace-nowrap"><span className={`rounded-full px-2 py-0.5 text-xs font-medium ${d.frequence === 'ponctuel' ? 'bg-amber-50 text-amber-700' : 'bg-blue-50 text-blue-700'}`}>{FREQUENCES.find(f => f.id === d.frequence)?.label}</span>{stopped && <span className="ml-1.5 text-xs text-slate-400">arrêtée</span>}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-900">{eur(d.montant, 2)}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-500">{d.frequence === 'ponctuel' ? '—' : eur(monthlyEquivalent(d), 2)}</td>
                    <td className="px-4 py-3 whitespace-nowrap text-xs text-slate-500">{new Date(d.date_debut).toLocaleDateString('fr-FR')}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                        {d.frequence !== 'ponctuel' && !stopped && <button onClick={() => void stop(d)} title="Arrêter à partir d'aujourd'hui" className="rounded-lg px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800">Arrêter</button>}
                        <button onClick={() => openEdit(d)} title="Modifier" aria-label="Modifier" className="rounded-lg p-1.5 text-slate-400 hover:bg-blue-50 hover:text-blue-600"><Pencil className="h-3.5 w-3.5" /></button>
                        <button onClick={() => void remove(d)} title="Supprimer" aria-label="Supprimer" className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-3.5 w-3.5" /></button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {shown.length === 0 && <div className="py-14 text-center text-slate-400"><p className="font-medium">{rows.length ? 'Aucune dépense dans ce filtre' : 'Aucune dépense enregistrée'}</p>{!rows.length && <button onClick={openNew} className="mt-3 text-sm font-medium text-blue-600 hover:text-blue-800">Ajouter la première dépense</button>}</div>}
        </div>
        {shown.length > PAGE_SIZE && (
          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-sm">
            <span className="text-slate-500">{(current - 1) * PAGE_SIZE + 1}–{Math.min(current * PAGE_SIZE, shown.length)} sur {shown.length}</span>
            <div className="flex items-center gap-1">
              <button onClick={() => setPage(Math.max(1, current - 1))} disabled={current === 1} aria-label="Page précédente" className="rounded-lg border border-slate-200 p-2 hover:bg-slate-50 disabled:opacity-40"><ChevronLeft className="h-4 w-4" /></button>
              <span className="px-2 text-slate-600">Page {current} / {totalPages}</span>
              <button onClick={() => setPage(Math.min(totalPages, current + 1))} disabled={current === totalPages} aria-label="Page suivante" className="rounded-lg border border-slate-200 p-2 hover:bg-slate-50 disabled:opacity-40"><ChevronRight className="h-4 w-4" /></button>
            </div>
          </div>
        )}
      </div>

      {detail && <FournisseurDialog libelle={detail} onClose={() => setDetail('')} />}

      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" onMouseDown={() => setOpen(false)}>
          <form onSubmit={save} onMouseDown={e => e.stopPropagation()} className="max-h-[92vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-xl bg-white p-5 shadow-xl sm:p-6">
<EntityFilter all={false} value={form.legal_entity} onChange={legal_entity=>setForm({...form,legal_entity})}/>
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">{editing ? 'Modifier la dépense' : 'Nouvelle dépense'}</h2>
              <button type="button" onClick={() => setOpen(false)} aria-label="Fermer" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"><X className="h-5 w-5" /></button>
            </div>
            <div>
              <span className="mb-1 block text-xs font-medium text-slate-600">Service</span>
              <ServicePicker selected={detectService(form.fournisseur, form.libelle)} onPick={pickService} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Nom *</label>
              <input className={field} value={form.libelle} onChange={e => setForm({ ...form, libelle: e.target.value })} placeholder="Ex. Hébergement du site" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Catégorie</label>
                <input className={field} list="depense-categories" value={form.categorie} onChange={e => setForm({ ...form, categorie: e.target.value })} placeholder="Choisir ou écrire" />
                <datalist id="depense-categories">{categoryChoices.map(c => <option key={c} value={c} />)}</datalist>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Fournisseur</label>
                <input className={field} value={form.fournisseur} onChange={e => setForm({ ...form, fournisseur: e.target.value })} placeholder="Netlify, Supabase, OpenAI…" />
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-600">Fréquence</label>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {FREQUENCES.map(f => <button key={f.id} type="button" title={f.hint} onClick={() => setForm({ ...form, frequence: f.id })} className={`rounded-lg border px-2 py-2 text-sm font-medium transition-colors ${form.frequence === f.id ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>{f.label}</button>)}
              </div>
              <p className="mt-1.5 text-xs text-slate-400">{FREQUENCES.find(f => f.id === form.frequence)?.hint}.</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Montant (€) *</label>
                <input className={field} inputMode="decimal" value={form.montant} onChange={e => setForm({ ...form, montant: e.target.value })} placeholder="0,00" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">{form.frequence === 'ponctuel' ? 'Date' : 'Depuis le'}</label>
                <input type="date" className={field} value={form.date_debut} onChange={e => setForm({ ...form, date_debut: e.target.value })} />
              </div>
              {form.frequence !== 'ponctuel' && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Jusqu'au <span className="font-normal text-slate-400">(facultatif)</span></label>
                  <input type="date" className={field} value={form.date_fin} onChange={e => setForm({ ...form, date_fin: e.target.value })} />
                </div>
              )}
            </div>
            {form.montant && Number(form.montant.replace(',', '.')) > 0 && form.frequence !== 'ponctuel' && (
              <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">Soit environ <strong className="text-slate-800">{eur(Number(form.montant.replace(',', '.')) / monthsPerPayment[form.frequence], 2)}</strong> par mois et <strong className="text-slate-800">{eur((Number(form.montant.replace(',', '.')) / monthsPerPayment[form.frequence]) * 12, 0)}</strong> par an.</p>
            )}
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Notes</label>
              <textarea className={field} rows={2} value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} placeholder="Plan, usage, numéro de contrat…" />
            </div>
            {formError && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</p>}
            <div className="flex gap-3">
              <button type="button" onClick={() => setOpen(false)} className="flex-1 rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50">Annuler</button>
              <button type="submit" disabled={saving} className="flex-1 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50">{saving ? 'Enregistrement…' : editing ? 'Enregistrer' : 'Ajouter'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
