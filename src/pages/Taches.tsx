import { useEffect, useState, useCallback } from 'react';
import {
  Plus, Check, X, Calendar, User, CreditCard as Edit, Trash2,
  Bell, ChevronDown, ChevronUp, Zap,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import PageHeader from '../ui/PageHeader';
import InfoTip from '../ui/InfoTip';
import TaskDialog from '../components/TaskDialog';
import type { Tache, Contact } from '../types/database';
import RelanceTimeline, { ETAPES_CONFIG, RelanceEtape } from '../components/RelanceTimeline';
import { usePermissions } from '../contexts/PermissionsContext';
import { dateKeyInTimezone, formatInTimezone, safeTimezone, toZonedDateTimeInput, zonedDateTimeInputToIso } from '../lib/timezone';

type TacheWithContact = Tache & { contacts?: Contact | null };

type RelanceGroup = {
  contact: Contact;
  interaction_id: string | null;
  interaction_date: string;
  etapes: RelanceEtape[];
  expanded: boolean;
};

const JOURS_PAR_ETAPE: Record<number, number> = { 1: 2, 2: 5, 3: 7, 4: 15, 5: 30 };

function addDays(dateStr: string, days: number): string {
  const d = new Date(dateStr);
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
}

function isToday(dateStr: string, timezone: string): boolean {
  return dateStr === dateKeyInTimezone(new Date(), timezone);
}

function isPast(dateStr: string, timezone: string): boolean {
  return dateStr < dateKeyInTimezone(new Date(), timezone);
}

export default function Taches({ timezone: requestedTimezone, mode = 'taches' }: { timezone?: string; mode?: 'taches' | 'relances' }) {
  const timezone = safeTimezone(requestedTimezone);
  const { canModify, canDelete } = usePermissions();
  const [taches, setTaches] = useState<TacheWithContact[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [relanceGroups, setRelanceGroups] = useState<RelanceGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingTache, setEditingTache] = useState<Tache | null>(null);
  const activeTab = mode;
  const [quick, setQuick] = useState('');
  const [showRelanceModal, setShowRelanceModal] = useState(false);
  const [relanceContactId, setRelanceContactId] = useState('');
  const [relanceInteractionDate, setRelanceInteractionDate] = useState(dateKeyInTimezone(new Date(), timezone));

  const [formData, setFormData] = useState({
    contact_id: '', titre: '', description: '', date_echeance: '',
    statut: 'En attente' as Tache['statut'],
  });

  const loadData = useCallback(async () => {
    try {
      const [tRes, cRes, rRes] = await Promise.all([
        supabase.from('taches').select('*, contacts(*)').order('date_echeance', { ascending: true }),
        supabase.from('contacts').select('*').order('nom', { ascending: true }),
        supabase.from('relances').select('*, contacts(*)').order('date_relance', { ascending: true }),
      ]);
      setTaches(tRes.data || []);
      setContacts(cRes.data || []);

      // Build relance groups by contact
      const raw: any[] = rRes.data || [];
      const map = new Map<string, RelanceGroup>();
      for (const r of raw) {
        const cid = r.contact_id;
        if (!map.has(cid)) {
          map.set(cid, {
            contact: r.contacts as Contact,
            interaction_id: r.interaction_id,
            interaction_date: r.date_relance, // fallback
            etapes: [],
            expanded: false,
          });
        }
        const group = map.get(cid)!;
        const dateStr: string = r.date_relance;
        group.etapes.push({
          id: r.id,
          etape: r.etape,
          label: `J+${JOURS_PAR_ETAPE[r.etape]}`,
          jours: JOURS_PAR_ETAPE[r.etape],
          date_relance: dateStr,
          statut: r.statut,
          isPast: isPast(dateStr, timezone),
          isToday: isToday(dateStr, timezone),
        });
      }
      // Sort etapes inside each group
      for (const g of map.values()) {
        g.etapes.sort((a, b) => a.etape - b.etape);
      }
      setRelanceGroups(Array.from(map.values()));
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  }, [timezone]);

  useEffect(() => { loadData(); }, [loadData]);

  const resetForm = () => {
    setFormData({ contact_id: '', titre: '', description: '', date_echeance: '', statut: 'En attente' });
    setEditingTache(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const { error } = await supabase.rpc('save_task_local_time', {
        p_task_id: editingTache?.id || null,
        p_contact_id: formData.contact_id || null,
        p_titre: formData.titre,
        p_description: formData.description,
        p_local_datetime: formData.date_echeance || null,
        p_timezone: timezone,
        p_statut: formData.statut,
      });
      if (error) throw error;
      setShowModal(false); resetForm(); loadData();
    } catch (err) { console.error(err); }
  };

  const handleEdit = (t: Tache) => {
    setEditingTache(t);
    setFormData({
      contact_id: t.contact_id || '',
      titre: t.titre,
      description: t.description,
      date_echeance: t.date_echeance ? toZonedDateTimeInput(t.date_echeance, timezone) : '',
      statut: t.statut,
    });
    setShowModal(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Supprimer cette tâche ?')) return;
    await supabase.from('taches').delete().eq('id', id);
    loadData();
  };

  const addQuick = async (e: React.FormEvent) => {
    e.preventDefault();
    const titre = quick.trim(); if (!titre) return;
    const { error } = await supabase.rpc('save_task_local_time', { p_task_id: null, p_contact_id: null, p_titre: titre, p_description: '', p_local_datetime: null, p_timezone: timezone, p_statut: 'En attente' });
    if (!error) { setQuick(''); loadData(); }
  };
  const toggleStatut = async (t: Tache) => {
    const newStatut = t.statut === 'En attente' ? 'Terminé' : 'En attente';
    await supabase.from('taches').update({ statut: newStatut }).eq('id', t.id);
    loadData();
  };

  // Create a full relance sequence for a contact
  const createRelanceSequence = async () => {
    if (!relanceContactId) return;
    // Delete existing pending relances for this contact to reset
    await supabase.from('relances').delete().eq('contact_id', relanceContactId).eq('statut', 'en_attente');

    const rows = ETAPES_CONFIG.map(cfg => ({
      contact_id: relanceContactId,
      etape: cfg.etape,
      date_relance: addDays(relanceInteractionDate, cfg.jours),
      statut: 'en_attente',
    }));
    await supabase.from('relances').insert(rows);

    // Create matching taches for each step
    const contactObj = contacts.find(c => c.id === relanceContactId);
    if (contactObj) {
      const tacheRows = rows.map(r => ({
        contact_id: r.contact_id,
        titre: `Relance ${ETAPES_CONFIG.find(c => c.etape === r.etape)?.label} — ${contactObj.prenom} ${contactObj.nom}`,
        description: `Relance automatique étape ${r.etape} (${ETAPES_CONFIG.find(c => c.etape === r.etape)?.label})`,
        date_echeance: zonedDateTimeInputToIso(r.date_relance + 'T09:00', timezone),
        statut: 'En attente',
      }));
      await supabase.from('taches').insert(tacheRows);
    }

    setShowRelanceModal(false);
    setRelanceContactId('');
    loadData();
  };

  const markRelance = async (id: string, statut: 'fait' | 'ignore' | 'en_attente') => {
    await supabase.from('relances').update({ statut }).eq('id', id);
    loadData();
  };

  const toggleGroupExpanded = (contactId: string) => {
    setRelanceGroups(prev => prev.map(g => g.contact.id === contactId ? { ...g, expanded: !g.expanded } : g));
  };

  // Counts
  const pendingRelances = relanceGroups.flatMap(g => g.etapes).filter(e => e.statut === 'en_attente' && (e.isToday || e.isPast)).length;
  const tachesEnAttente = taches.filter(t => t.statut === 'En attente').length;

  const fmtDate = (d: string | null) => {
    if (!d) return 'Pas de date';
    return formatInTimezone(d, timezone, { day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  };
  const isOverdue = (d: string | null) => !!d && new Date(d) < new Date();

  if (loading) return <div className="flex items-center justify-center h-64"><div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" /></div>;

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      {mode === 'taches' ? (
        <PageHeader
          title={<span className="inline-flex items-center gap-2">Tâches<InfoTip text="Vos actions à faire, avec ou sans date : appeler un client, préparer un devis, envoyer un document. Ajoutez-en une en tapant dans le champ ci-dessous, puis Entrée." /></span>}
          subtitle={`${tachesEnAttente} en attente${taches.filter(t => t.statut === 'En attente' && isOverdue(t.date_echeance)).length ? ` · ${taches.filter(t => t.statut === 'En attente' && isOverdue(t.date_echeance)).length} en retard` : ''}`}
          actions={<button onClick={() => { resetForm(); setShowModal(true); }} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800"><Plus className="h-4 w-4" />Nouvelle tâche</button>}
        />
      ) : (
        <PageHeader
          title={<span className="inline-flex items-center gap-2">Relances<InfoTip text="Une relance est un rappel automatique pour recontacter un prospect après un échange : J+2, J+5, J+7, J+15 puis J+30. Elle se crée à partir d'un contact et vous prévient le jour venu." /></span>}
          subtitle={`${pendingRelances} à faire aujourd'hui · ${relanceGroups.length} séquence${relanceGroups.length > 1 ? 's' : ''} en cours`}
          actions={<button onClick={() => setShowRelanceModal(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800"><Zap className="h-4 w-4" />Nouvelle séquence</button>}
        />
      )}

      {activeTab === 'taches' && (() => {
        const open = taches.filter(t => t.statut === 'En attente');
        const sections: { key: string; title: string; tone?: string; items: TacheWithContact[] }[] = [
          { key: 'late', title: 'En retard', tone: 'text-red-600', items: open.filter(t => t.date_echeance && isPast(dateKeyInTimezone(t.date_echeance, timezone), timezone)) },
          { key: 'today', title: "Aujourd'hui", items: open.filter(t => t.date_echeance && isToday(dateKeyInTimezone(t.date_echeance, timezone), timezone)) },
          { key: 'next', title: 'À venir', items: open.filter(t => t.date_echeance && dateKeyInTimezone(t.date_echeance, timezone) > dateKeyInTimezone(new Date(), timezone)) },
          { key: 'none', title: 'Sans date', items: open.filter(t => !t.date_echeance) },
        ];
        const done = taches.filter(t => t.statut === 'Terminé');
        const row = (tache: TacheWithContact) => {
          const late = tache.statut === 'En attente' && isOverdue(tache.date_echeance);
          const finished = tache.statut === 'Terminé';
          return (
            <li key={tache.id} className="group flex items-start gap-3 px-4 py-3 hover:bg-slate-50">
              <button onClick={() => toggleStatut(tache)} disabled={!canModify} aria-label={finished ? 'Rouvrir' : 'Terminer'} className={`mt-0.5 flex h-[18px] w-[18px] flex-shrink-0 items-center justify-center rounded-full border transition-colors ${finished ? 'border-slate-900 bg-slate-900' : 'border-slate-300 hover:border-slate-900'}`}>{finished && <Check className="h-3 w-3 text-white" />}</button>
              <div className="min-w-0 flex-1">
                <p className={`text-sm ${finished ? 'text-slate-400 line-through' : 'font-medium text-slate-900'}`}>{tache.titre}</p>
                {tache.description && <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">{tache.description}</p>}
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-400">
                  {tache.contacts && <span className="inline-flex items-center gap-1"><User className="h-3 w-3" />{tache.contacts.prenom} {tache.contacts.nom}</span>}
                  {tache.date_echeance && <span className={`inline-flex items-center gap-1 ${late ? 'font-medium text-red-600' : ''}`}><Calendar className="h-3 w-3" />{fmtDate(tache.date_echeance)}</span>}
                </div>
              </div>
              <div className="flex flex-shrink-0 gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                {canModify && <button onClick={() => handleEdit(tache)} title="Modifier" className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-900"><Edit className="h-3.5 w-3.5" /></button>}
                {canDelete && <button onClick={() => handleDelete(tache.id)} title="Supprimer" className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-3.5 w-3.5" /></button>}
              </div>
            </li>
          );
        };
        return (
          <div className="space-y-6">
            {canModify && <form onSubmit={addQuick} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 focus-within:border-slate-400"><Plus className="h-4 w-4 flex-shrink-0 text-slate-400" /><input value={quick} onChange={e => setQuick(e.target.value)} placeholder="Ajouter une tâche et appuyer sur Entrée…" className="min-w-0 flex-1 bg-transparent text-sm placeholder:text-slate-400 focus:outline-none" />{quick && <span className="text-xs text-slate-400">Entrée</span>}</form>}
            {sections.filter(sec => sec.items.length).map(sec => (
              <section key={sec.key}>
                <h2 className={`mb-2 px-1 text-xs font-medium ${sec.tone ?? 'text-slate-500'}`}>{sec.title} · {sec.items.length}</h2>
                <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">{sec.items.map(row)}</ul>
              </section>
            ))}
            {open.length === 0 && (
              <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center"><Check className="mx-auto mb-3 h-6 w-6 text-slate-300" /><p className="text-sm font-medium text-slate-700">Tout est à jour</p><p className="mt-1 text-sm text-slate-400">Aucune tâche en attente.</p></div>
            )}
            {done.length > 0 && (
              <details className="group/done">
                <summary className="cursor-pointer list-none px-1 text-xs font-medium text-slate-500 hover:text-slate-900">Terminées · {done.length}</summary>
                <ul className="mt-2 divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">{done.map(row)}</ul>
              </details>
            )}
          </div>
        );
      })()}

      {/* ── RELANCES TAB ── */}
      {activeTab === 'relances' && (() => {
        const due = relanceGroups.flatMap(g => g.etapes.filter(e => e.statut === 'en_attente' && (e.isToday || e.isPast)).map(e => ({ e, contact: g.contact })));
        return (
          <div className="space-y-6">
            <section>
              <h2 className="mb-2 flex items-center gap-1.5 px-1 text-xs font-medium text-slate-500">À relancer aujourd'hui · {due.length}<InfoTip text="Contacts dont une étape de relance (J+2, J+5…) arrive à échéance ou est en retard. Après avoir relancé, cliquez sur « Fait »." /></h2>
              {due.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center"><Bell className="mx-auto mb-3 h-6 w-6 text-slate-300" /><p className="text-sm font-medium text-slate-700">Aucune relance à faire</p><p className="mt-1 text-sm text-slate-400">Les prochaines apparaîtront ici le jour venu.</p></div>
              ) : (
                <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
                  {due.map(({ e, contact }) => (
                    <li key={e.id} className="flex items-center gap-3 px-4 py-3">
                      <span className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg text-xs font-semibold ${e.isPast && !e.isToday ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700'}`}>{e.label}</span>
                      <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-slate-900">{contact.prenom} {contact.nom}</p><p className="truncate text-xs text-slate-400">{contact.entreprise || contact.secteur_activite || contact.pays} · prévue le {new Date(e.date_relance).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}{e.isPast && !e.isToday ? ' · en retard' : ''}</p></div>
                      {canModify && <div className="flex flex-shrink-0 gap-1.5">
                        <button onClick={() => markRelance(e.id, 'ignore')} className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100">Ignorer</button>
                        <button onClick={() => markRelance(e.id, 'fait')} className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"><Check className="h-3.5 w-3.5" />Fait</button>
                      </div>}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section>
              <h2 className="mb-2 flex items-center gap-1.5 px-1 text-xs font-medium text-slate-500">Séquences en cours · {relanceGroups.length}<InfoTip text="Une séquence programme 5 relances à J+2, J+5, J+7, J+15 et J+30 après un premier échange. Dépliez un contact pour voir ou corriger chaque étape." /></h2>
              {relanceGroups.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white px-6 py-14 text-center">
                  <Zap className="mx-auto mb-3 h-6 w-6 text-slate-300" /><p className="text-sm font-medium text-slate-700">Aucune séquence de relance</p>
                  <p className="mb-5 mt-1 text-sm text-slate-400">Programmez des relances à J+2, J+5, J+7, J+15 et J+30 pour un contact.</p>
                  <button onClick={() => setShowRelanceModal(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800"><Zap className="h-4 w-4" />Créer une séquence</button>
                </div>
              ) : (
                <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
                  {relanceGroups.map(group => {
                    const nextPending = group.etapes.find(x => x.statut === 'en_attente');
                    const allDone = group.etapes.every(x => x.statut === 'fait' || x.statut === 'ignore');
                    return (
                      <li key={group.contact.id}>
                        <button onClick={() => toggleGroupExpanded(group.contact.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50">
                          <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600">{group.contact.prenom?.[0]?.toUpperCase()}{group.contact.nom?.[0]?.toUpperCase()}</span>
                          <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-slate-900">{group.contact.prenom} {group.contact.nom}</span><span className="block truncate text-xs text-slate-400">{allDone ? 'Séquence terminée' : nextPending ? `Prochaine : ${nextPending.label} · ${new Date(nextPending.date_relance).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}` : ''}</span></span>
                          <span className="hidden sm:block"><RelanceTimeline etapes={group.etapes} onMarkDone={() => {}} onMarkIgnore={() => {}} onMarkPending={() => {}} compact /></span>
                          {group.expanded ? <ChevronUp className="h-4 w-4 flex-shrink-0 text-slate-400" /> : <ChevronDown className="h-4 w-4 flex-shrink-0 text-slate-400" />}
                        </button>
                        {group.expanded && (
                          <div className="border-t border-slate-100 bg-slate-50/60 px-4 pb-4 pt-3">
                            <RelanceTimeline etapes={group.etapes} onMarkDone={canModify ? id => markRelance(id, 'fait') : undefined} onMarkIgnore={canModify ? id => markRelance(id, 'ignore') : undefined} onMarkPending={canModify ? id => markRelance(id, 'en_attente') : undefined} />
                            {canDelete && <div className="mt-3 flex justify-end"><button onClick={async () => { if (!confirm('Supprimer toute la séquence pour ce contact ?')) return; await supabase.from('relances').delete().eq('contact_id', group.contact.id); loadData(); }} className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-red-600"><Trash2 className="h-3 w-3" />Supprimer la séquence</button></div>}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        );
      })()}

      {showModal && <TaskDialog editing={Boolean(editingTache)} form={formData} setForm={setFormData} contacts={contacts} timezone={timezone} onSubmit={handleSubmit} onClose={() => { setShowModal(false); resetForm(); }} />}

      {/* ── RELANCE MODAL ── */}
      {showRelanceModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4">
          <div className="bg-white rounded-xl shadow-sm max-w-lg w-full">
            <div className="px-4 py-4 sm:px-6 sm:py-5 border-b border-slate-100 flex justify-between items-center">
              <div>
                <h2 className="text-xl font-semibold text-slate-900">Nouvelle séquence de relance</h2>
                <p className="text-sm text-slate-500 mt-0.5">J+2, J+5, J+7, J+15, J+30</p>
              </div>
              <button onClick={() => setShowRelanceModal(false)} className="p-2 hover:bg-slate-100 rounded-xl"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-4 space-y-5 sm:p-6">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-2 ">Contact *</label>
                <select value={relanceContactId} onChange={e => setRelanceContactId(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-amber-500 outline-none bg-white">
                  <option value="">— Choisir un contact —</option>
                  {contacts.map(c => <option key={c.id} value={c.id}>{c.prenom} {c.nom}{c.entreprise ? ` — ${c.entreprise}` : ''}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-2 ">Date du premier contact (J)</label>
                <input type="date" value={relanceInteractionDate} onChange={e => setRelanceInteractionDate(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-amber-500 outline-none" />
              </div>

              {/* Preview */}
              {relanceContactId && (
                <div className="bg-amber-50 rounded-xl p-4 border border-amber-200">
                  <p className="text-xs font-semibold text-amber-700 mb-3">Aperçu de la séquence</p>
                  <div className="space-y-2">
                    {ETAPES_CONFIG.map(cfg => (
                      <div key={cfg.etape} className="flex items-center justify-between text-sm">
                        <div className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded-full bg-amber-100 flex items-center justify-center text-xs font-semibold text-amber-700">{cfg.etape}</div>
                          <span className="font-semibold text-slate-700">{cfg.label}</span>
                        </div>
                        <span className="text-slate-600">
                          {new Date(addDays(relanceInteractionDate, cfg.jours)).toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit', month: 'long' })}
                        </span>
                      </div>
                    ))}
                  </div>
                  <p className="text-xs text-amber-600 mt-3">5 tâches seront créées automatiquement dans votre agenda.</p>
                </div>
              )}

              <div className="flex gap-3">
                <button onClick={() => setShowRelanceModal(false)} className="flex-1 px-4 py-2.5 border border-slate-200 text-slate-700 rounded-xl text-sm font-medium hover:bg-slate-50">Annuler</button>
                <button onClick={createRelanceSequence} disabled={!relanceContactId} className="flex-1 px-4 py-2.5 bg-amber-500 text-white rounded-xl text-sm font-semibold hover:bg-amber-600 disabled:opacity-40 disabled:cursor-not-allowed shadow-sm">
                  Créer la séquence
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
