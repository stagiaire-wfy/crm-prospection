import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, ExternalLink, List, Plus, Trash2, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import PageHeader from '../ui/PageHeader';
import InfoTip from '../ui/InfoTip';
import { RESEAUX, FORMATS, STATUTS, OBJECTIFS } from './editorial';
import { Stat, btn, btnGhost, Field, TextInput, Select, field } from './kit';

type Item = { id: string; client_id: string | null; date_publication_prevue: string; reseau: string; type_contenu: string; titre_idee: string; contenu_bref: string | null; statut: string; objectif: string | null; pilier: string | null; lien_publication: string | null; notes: string | null; clients?: { prenom: string; nom: string; entreprise: string | null } | null };
type ClientRow = { id: string; prenom: string; nom: string; entreprise: string | null };
const MONTHS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
const WEEKDAYS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const empty = { id: '', client_id: '', date_publication_prevue: key(new Date()), reseau: 'instagram', type_contenu: 'post_reseau', titre_idee: '', contenu_bref: '', statut: 'idee', objectif: '', pilier: '', lien_publication: '', notes: '' };

// scope « own » : calendrier de WebFitYou (client_id vide) ; « clients » : calendrier des clients.
export default function CalendrierEditorial({ scope }: { scope: 'own' | 'clients' }) {
  const own = scope === 'own';
  const [items, setItems] = useState<Item[]>([]);
  const [clients, setClients] = useState<ClientRow[]>([]);
  const [view, setView] = useState<'mois' | 'liste'>('mois');
  const [cursor, setCursor] = useState(() => { const d = new Date(); d.setDate(1); return d; });
  const [reseau, setReseau] = useState('');
  const [statut, setStatut] = useState('');
  const [clientFilter, setClientFilter] = useState('');
  const [form, setForm] = useState<typeof empty | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    let q = supabase.from('editorial_calendar_items').select('*, clients(prenom, nom, entreprise)').order('date_publication_prevue', { ascending: true }).limit(2000);
    q = own ? q.is('client_id', null) : q.not('client_id', 'is', null);
    const [a, b] = await Promise.all([q, own ? Promise.resolve({ data: [], error: null }) : supabase.from('clients').select('id, prenom, nom, entreprise').order('nom')]);
    if (a.error || b.error) { setError((a.error ?? b.error)!.message); return; }
    setError(''); setItems((a.data ?? []) as Item[]); setClients((b.data ?? []) as ClientRow[]);
  }, [own]);
  useEffect(() => { void load(); }, [load]);

  const shown = useMemo(() => items.filter(i => (!reseau || i.reseau === reseau) && (!statut || i.statut === statut) && (!clientFilter || i.client_id === clientFilter)), [items, reseau, statut, clientFilter]);
  const todayKey = key(new Date());
  const weekEnd = key(new Date(Date.now() + 7 * 864e5));
  const monthKey = todayKey.slice(0, 7);
  const kpi = {
    week: shown.filter(i => i.statut !== 'publie' && i.date_publication_prevue >= todayKey && i.date_publication_prevue <= weekEnd).length,
    late: shown.filter(i => i.statut !== 'publie' && i.statut !== 'idee' && i.date_publication_prevue < todayKey).length,
    published: shown.filter(i => i.statut === 'publie' && i.date_publication_prevue.startsWith(monthKey)).length,
    ideas: shown.filter(i => i.statut === 'idee').length,
  };
  const label = (i: Item) => i.clients ? (i.clients.entreprise || `${i.clients.prenom} ${i.clients.nom}`) : '';

  const days = useMemo(() => {
    const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const offset = (first.getDay() + 6) % 7;
    return Array.from({ length: 42 }, (_, n) => { const d = new Date(first); d.setDate(1 - offset + n); return d; });
  }, [cursor]);

  const save = async () => {
    if (!form || !form.titre_idee.trim() || (!own && !form.client_id)) return;
    const payload = { client_id: own ? null : form.client_id, date_publication_prevue: form.date_publication_prevue, reseau: form.reseau, type_contenu: form.type_contenu, titre_idee: form.titre_idee.trim(), contenu_bref: form.contenu_bref || null, statut: form.statut, objectif: form.objectif || null, pilier: form.pilier || null, lien_publication: form.lien_publication || null, notes: form.notes || null, ...(form.statut === 'publie' ? { published_at: new Date().toISOString() } : {}) };
    const { error: e } = form.id ? await supabase.from('editorial_calendar_items').update(payload).eq('id', form.id) : await supabase.from('editorial_calendar_items').insert(payload);
    if (e) { setError(e.message); return; }
    setForm(null); void load();
  };
  const advance = async (i: Item) => { const next = STATUTS[i.statut]?.next; if (!next) return; await supabase.from('editorial_calendar_items').update({ statut: next, ...(next === 'publie' ? { published_at: new Date().toISOString() } : {}) }).eq('id', i.id); void load(); };
  const remove = async (id: string) => { if (!confirm('Supprimer ce contenu ?')) return; await supabase.from('editorial_calendar_items').delete().eq('id', id); setForm(null); void load(); };
  const edit = (i: Item) => setForm({ id: i.id, client_id: i.client_id ?? '', date_publication_prevue: i.date_publication_prevue, reseau: i.reseau, type_contenu: i.type_contenu, titre_idee: i.titre_idee, contenu_bref: i.contenu_bref ?? '', statut: i.statut, objectif: i.objectif ?? '', pilier: i.pilier ?? '', lien_publication: i.lien_publication ?? '', notes: i.notes ?? '' });

  const chipOf = (i: Item) => (
    <button key={i.id} onClick={() => edit(i)} className={`flex w-full items-center gap-1.5 truncate rounded px-1.5 py-1 text-left text-[11px] font-medium ${RESEAUX[i.reseau]?.chip ?? RESEAUX.autre.chip} ${i.statut === 'publie' ? 'opacity-60' : ''}`} title={i.titre_idee}>
      <span className={`h-1.5 w-1.5 flex-shrink-0 rounded-full ${i.statut === 'publie' ? 'bg-emerald-500' : i.statut === 'idee' ? 'bg-slate-400' : 'bg-blue-500'}`} /><span className="truncate">{i.titre_idee}</span>
    </button>
  );

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title={<span className="inline-flex items-center gap-2">{own ? 'Calendrier éditorial WebFitYou' : 'Calendrier éditorial clients'}<InfoTip text={own ? "Planifiez ce que WebFitYou publie : articles de blog, posts, reels, newsletters. Chaque contenu passe par les étapes Idée → Rédaction → Validation → Planifié → Publié." : "Contenus planifiés pour vos clients, par réseau et par format. Filtrez par client pour voir son planning."} /></span>}
        subtitle={own ? "Votre propre ligne éditoriale : ce que vous publiez pour attirer des prospects." : 'Les contenus que vous produisez pour chaque client.'}
        actions={<button className={btn} onClick={() => setForm({ ...empty, client_id: clientFilter })}><Plus className="h-4 w-4" />Nouveau contenu</button>}
      />
      {error && <p className="mb-4 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="À publier (7 jours)" value={kpi.week} /><Stat label="En retard" value={kpi.late} hint="Prévus avant aujourd'hui, non publiés" /><Stat label="Publiés ce mois" value={kpi.published} /><Stat label="Idées en réserve" value={kpi.ideas} />
      </div>

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-sm">
            {([['mois', 'Mois', CalendarDays], ['liste', 'Liste', List]] as const).map(([id, text, Icon]) => <button key={id} onClick={() => setView(id)} className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 font-medium ${view === id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900'}`}><Icon className="h-3.5 w-3.5" />{text}</button>)}
          </div>
          {view === 'mois' && <div className="flex items-center"><button aria-label="Mois précédent" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><ChevronLeft className="h-4 w-4" /></button><span className="min-w-32 text-center text-sm font-semibold text-slate-900">{MONTHS[cursor.getMonth()]} {cursor.getFullYear()}</span><button aria-label="Mois suivant" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><ChevronRight className="h-4 w-4" /></button></div>}
        </div>
        <div className="flex flex-wrap gap-2">
          {!own && <Select value={clientFilter} onChange={e => setClientFilter(e.target.value)} className="!w-auto"><option value="">Tous les clients</option>{clients.map(c => <option key={c.id} value={c.id}>{c.entreprise || `${c.prenom} ${c.nom}`}</option>)}</Select>}
          <Select value={reseau} onChange={e => setReseau(e.target.value)} className="!w-auto"><option value="">Tous les canaux</option>{Object.entries(RESEAUX).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Select>
          <Select value={statut} onChange={e => setStatut(e.target.value)} className="!w-auto"><option value="">Tous les statuts</option>{Object.entries(STATUTS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Select>
        </div>
      </div>

      {view === 'mois' && (
        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="mb-1 grid grid-cols-7">{WEEKDAYS.map(d => <div key={d} className="py-2 text-center text-xs font-medium text-slate-400">{d}</div>)}</div>
          <div className="grid grid-cols-7 gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-200">
            {days.map(d => {
              const k = key(d); const list = shown.filter(i => i.date_publication_prevue === k); const inMonth = d.getMonth() === cursor.getMonth();
              return (
                <div key={k} className={`group min-h-[88px] space-y-1 p-1.5 ${inMonth ? 'bg-white' : 'bg-slate-50'}`}>
                  <div className="flex items-center justify-between"><span className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-medium ${k === todayKey ? 'bg-slate-900 text-white' : inMonth ? 'text-slate-700' : 'text-slate-300'}`}>{d.getDate()}</span><button onClick={() => setForm({ ...empty, date_publication_prevue: k, client_id: clientFilter })} aria-label="Ajouter" className="hidden rounded p-0.5 text-slate-300 hover:bg-slate-100 hover:text-slate-700 group-hover:block"><Plus className="h-3 w-3" /></button></div>
                  {list.slice(0, 3).map(chipOf)}{list.length > 3 && <p className="px-1 text-[11px] text-slate-400">+{list.length - 3}</p>}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {view === 'liste' && (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          {shown.length === 0 ? <p className="px-5 py-14 text-center text-sm text-slate-400">Aucun contenu. Ajoutez une idée pour commencer votre planning.</p> : (
            <ul className="divide-y divide-slate-100">
              {shown.map(i => (
                <li key={i.id} className="flex items-center gap-3 px-5 py-3">
                  <span className="w-14 flex-shrink-0 text-xs tabular-nums text-slate-400">{new Date(`${i.date_publication_prevue}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</span>
                  <span className={`flex-shrink-0 rounded-md px-2 py-0.5 text-xs font-medium ${RESEAUX[i.reseau]?.chip ?? RESEAUX.autre.chip}`}>{RESEAUX[i.reseau]?.label ?? i.reseau}</span>
                  <button onClick={() => edit(i)} className="min-w-0 flex-1 text-left"><span className="block truncate text-sm font-medium text-slate-900">{i.titre_idee}</span><span className="block truncate text-xs text-slate-400">{[FORMATS[i.type_contenu], i.pilier, label(i), i.objectif].filter(Boolean).join(' · ')}</span></button>
                  {i.lien_publication && <a href={i.lien_publication} target="_blank" rel="noopener noreferrer" className="text-slate-400 hover:text-slate-900" aria-label="Voir la publication"><ExternalLink className="h-4 w-4" /></a>}
                  <button onClick={() => void advance(i)} disabled={!STATUTS[i.statut]?.next} title={STATUTS[i.statut]?.next ? `Passer à : ${STATUTS[STATUTS[i.statut].next!].label}` : undefined} className={`flex-shrink-0 rounded-md px-2 py-0.5 text-xs font-medium ${STATUTS[i.statut]?.chip}`}>{STATUTS[i.statut]?.label ?? i.statut}</button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {form && (
        <div className="fixed inset-0 z-[1200] flex items-end justify-center bg-black/30 p-0 sm:items-center sm:p-4">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-2xl bg-white shadow-xl sm:rounded-xl">
            <div className="sticky top-0 flex items-center justify-between border-b border-slate-200 bg-white px-5 py-3"><h2 className="text-sm font-semibold text-slate-900">{form.id ? 'Modifier le contenu' : 'Nouveau contenu'}</h2><button onClick={() => setForm(null)} aria-label="Fermer" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button></div>
            <div className="grid gap-4 p-5 sm:grid-cols-2">
              {!own && <div className="sm:col-span-2"><Field label="Client"><Select value={form.client_id} onChange={e => setForm({ ...form, client_id: e.target.value })}><option value="">Choisir…</option>{clients.map(c => <option key={c.id} value={c.id}>{c.entreprise || `${c.prenom} ${c.nom}`}</option>)}</Select></Field></div>}
              <div className="sm:col-span-2"><Field label="Titre ou idée"><TextInput value={form.titre_idee} onChange={e => setForm({ ...form, titre_idee: e.target.value })} placeholder="5 erreurs qui font perdre des clients sur un site vitrine" /></Field></div>
              <Field label="Date de publication"><TextInput type="date" value={form.date_publication_prevue} onChange={e => setForm({ ...form, date_publication_prevue: e.target.value })} /></Field>
              <Field label="Statut"><Select value={form.statut} onChange={e => setForm({ ...form, statut: e.target.value })}>{Object.entries(STATUTS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Select></Field>
              <Field label="Canal"><Select value={form.reseau} onChange={e => setForm({ ...form, reseau: e.target.value })}>{Object.entries(RESEAUX).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Select></Field>
              <Field label="Format"><Select value={form.type_contenu} onChange={e => setForm({ ...form, type_contenu: e.target.value })}>{Object.entries(FORMATS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
              <Field label="Objectif"><Select value={form.objectif} onChange={e => setForm({ ...form, objectif: e.target.value })}><option value="">Non défini</option>{OBJECTIFS.map(o => <option key={o}>{o}</option>)}</Select></Field>
              <Field label="Pilier de contenu"><TextInput value={form.pilier} onChange={e => setForm({ ...form, pilier: e.target.value })} placeholder="SEO, étude de cas, coulisses…" /></Field>
              <div className="sm:col-span-2"><Field label="Brief / contenu"><textarea className={`${field} resize-none`} rows={4} value={form.contenu_bref} onChange={e => setForm({ ...form, contenu_bref: e.target.value })} placeholder="Angle, points clés, appel à l'action…" /></Field></div>
              <div className="sm:col-span-2"><Field label="Lien de la publication"><TextInput value={form.lien_publication} onChange={e => setForm({ ...form, lien_publication: e.target.value })} placeholder="https://" /></Field></div>
            </div>
            <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3">
              {form.id ? <button onClick={() => void remove(form.id)} className="inline-flex items-center gap-1 text-sm text-slate-400 hover:text-red-600"><Trash2 className="h-4 w-4" />Supprimer</button> : <span />}
              <div className="flex gap-2"><button className={btnGhost} onClick={() => setForm(null)}>Annuler</button><button className={btn} onClick={() => void save()}>Enregistrer</button></div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
