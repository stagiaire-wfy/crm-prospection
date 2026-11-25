import { useEffect, useMemo, useState } from 'react';
import {
  Building2, ChevronRight, Download, Eye, FileText, Globe, Hash,
  Check, Mail, MapPin, Monitor, Pencil, Phone, Plus, Smartphone, Tag, Trash2, UserRound, X,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import type { Contact, Interaction, ContactDocument } from '../types/database';
import { usePermissions } from '../contexts/PermissionsContext';
import QuickInteractionModal from './QuickInteractionModal';
import { MoodBadge, MoodPicker } from './MoodPicker';

const STATUT_COLORS: Record<string, string> = {
  'Nouveau': 'bg-slate-100 text-slate-700',
  'En cours': 'bg-blue-100 text-blue-700',
  'Converti': 'bg-emerald-100 text-emerald-700',
  'Perdu': 'bg-red-100 text-red-700',
};

const TYPE_COLORS: Record<string, string> = {
  'Appel': 'bg-blue-50 text-blue-700 border-blue-200',
  'Email': 'bg-violet-50 text-violet-700 border-violet-200',
  'WhatsApp': 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'SMS': 'bg-orange-50 text-orange-700 border-orange-200',
  'Facebook': 'bg-blue-50 text-blue-800 border-blue-300',
  'Instagram': 'bg-pink-50 text-pink-700 border-pink-200',
};

function fmtSize(bytes: number) {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

function PageSpeedBadge({ score }: { score: number }) {
  const color = score >= 90 ? 'bg-emerald-100 text-emerald-700'
    : score >= 50 ? 'bg-amber-100 text-amber-700'
    : 'bg-red-100 text-red-700';
  return <span className={`rounded px-2 py-0.5 text-xs font-semibold ${color}`}>{score}</span>;
}

type Props = {
  contact: Contact;
  onClose: () => void;
  onOpenFull: () => void;
  availableTags?: string[];
  onUpdated?: () => void;
  onEdit?: (contact: Contact) => void;
};

export default function ContactSidePanel({ contact, onClose, onOpenFull, availableTags = [], onUpdated, onEdit }: Props) {
  const { canModify, canDelete } = usePermissions();
  const [interactions, setInteractions] = useState<Interaction[]>([]);
  const [documents, setDocuments] = useState<ContactDocument[]>([]);
  const [tags, setTags] = useState<string[]>(contact.tags || []);
  const [newTag, setNewTag] = useState('');
  const [savingTags, setSavingTags] = useState(false);
  const [tagError, setTagError] = useState('');
  const [showInteraction, setShowInteraction] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState({ type: 'Appel' as Interaction['type'], resultat: '' as Interaction['resultat'], notes: '', qualite: null as number | null });
  const [savingInteraction, setSavingInteraction] = useState(false);
  const [interactionError, setInteractionError] = useState('');
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfName, setPdfName] = useState('');
  const [loadingPdf, setLoadingPdf] = useState(false);

  const tagChoices = useMemo(() => Array.from(new Set([...availableTags, ...tags]))
    .filter(Boolean).sort((a, b) => a.localeCompare(b, 'fr')), [availableTags, tags]);

  const loadActivity = async () => {
    const [{ data: interactionData }, { data: documentData }] = await Promise.all([
      supabase.from('interactions').select('*').eq('contact_id', contact.id)
        .order('date_heure', { ascending: false }).limit(6),
      supabase.from('contact_documents').select('*').eq('contact_id', contact.id)
        .order('created_at', { ascending: false }),
    ]);
    setInteractions(interactionData || []);
    setDocuments(documentData || []);
  };

  useEffect(() => {
    setTags(contact.tags || []);
    void loadActivity();
  }, [contact.id]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !showInteraction && !editingId) onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    };
  }, [onClose, pdfUrl, showInteraction, editingId]);

  const saveTags = async (nextTags: string[]) => {
    if (!canModify) return;
    setSavingTags(true);
    setTagError('');
    const normalized = Array.from(new Set(nextTags.map(tag => tag.trim()).filter(Boolean)));
    const { error } = await supabase.from('contacts').update({ tags: normalized }).eq('id', contact.id);
    setSavingTags(false);
    if (error) {
      setTagError(error.message);
      return;
    }
    setTags(normalized);
    onUpdated?.();
  };

  const toggleTag = (tag: string) => {
    void saveTags(tags.includes(tag) ? tags.filter(item => item !== tag) : [...tags, tag]);
  };

  const addCustomTag = () => {
    const value = newTag.trim();
    if (!value || tags.includes(value)) return;
    setNewTag('');
    void saveTags([...tags, value]);
  };

  const startEdit = (interaction: Interaction) => {
    setInteractionError('');
    setEditingId(interaction.id);
    setDraft({ type: interaction.type, resultat: interaction.resultat || '', notes: interaction.notes || '', qualite: interaction.qualite ?? null });
  };

  const saveEdit = async () => {
    if (!editingId) return;
    setSavingInteraction(true);
    setInteractionError('');
    const { error } = await supabase.from('interactions').update({ type: draft.type, resultat: draft.resultat, notes: draft.notes.trim(), qualite: draft.qualite }).eq('id', editingId);
    setSavingInteraction(false);
    if (error) { setInteractionError(error.message); return; }
    setEditingId(null);
    await loadActivity();
    onUpdated?.();
  };

  const removeInteraction = async (interaction: Interaction) => {
    if (!confirm('Supprimer cette interaction ?')) return;
    setInteractionError('');
    const { error } = await supabase.from('interactions').delete().eq('id', interaction.id);
    if (error) { setInteractionError(error.message); return; }
    await loadActivity();
    onUpdated?.();
  };

  const openPdf = async (doc: ContactDocument) => {
    setLoadingPdf(true);
    if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    const { data, error } = await supabase.storage.from('contact-documents').download(doc.storage_path);
    setLoadingPdf(false);
    if (error || !data) return;
    setPdfUrl(URL.createObjectURL(data));
    setPdfName(doc.nom_fichier);
  };

  const downloadPdf = async (doc: ContactDocument) => {
    const { data, error } = await supabase.storage.from('contact-documents').download(doc.storage_path);
    if (error || !data) return;
    const url = URL.createObjectURL(data);
    const link = document.createElement('a');
    link.href = url;
    link.download = doc.nom_fichier;
    link.click();
    URL.revokeObjectURL(url);
  };

  const displayName = [contact.prenom, contact.nom].filter(Boolean).join(' ');
  const initials = (contact.entreprise || displayName || '?').split(/\s+/).slice(0, 2)
    .map(word => word[0]).join('').toUpperCase();

  return (
    <>
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/55 p-3 backdrop-blur-sm sm:p-6" onMouseDown={onClose}>
        <section
          role="dialog"
          aria-modal="true"
          aria-label={`Fiche de ${contact.entreprise || displayName}`}
          className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-white/60 bg-white shadow-sm"
          onMouseDown={event => event.stopPropagation()}
        >
          <header className="flex flex-shrink-0 flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-7">
            <div className="flex min-w-0 flex-1 items-center gap-4">
              <div className="flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-xl bg-slate-900 text-lg font-semibold text-white shadow-sm">
                {initials || '?'}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="truncate text-xl font-semibold text-slate-900">{contact.entreprise || displayName || 'Contact'}</h2>
                  <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${STATUT_COLORS[contact.statut] || STATUT_COLORS.Nouveau}`}>{contact.statut}</span>
                  <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${contact.interet === 'Intéressé' ? 'bg-emerald-100 text-emerald-700' : contact.interet === 'Non intéressé' ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-500'}`}>
                    {contact.interet || 'À qualifier'}
                  </span>
                </div>
                <p className="mt-1 truncate text-sm text-slate-500">{displayName && displayName !== contact.entreprise ? displayName : contact.secteur_activite || 'Informations principales du contact'}</p>
              </div>
            </div>
            <div className="flex flex-shrink-0 flex-nowrap items-center gap-1.5">
              <button onClick={() => setShowInteraction(true)} title="Noter un appel, un email ou un message" className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800">
                <Plus className="h-4 w-4" />Interaction
              </button>
              {canModify && onEdit && <button onClick={() => onEdit(contact)} title="Modifier les informations du contact" className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
                <Pencil className="h-4 w-4" />Modifier
              </button>}
              <button onClick={onOpenFull} title="Ouvrir la fiche complète" className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
                Fiche complète <ChevronRight className="h-4 w-4" />
              </button>
              <button onClick={onClose} aria-label="Fermer" title="Fermer" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><X className="h-5 w-5" /></button>
            </div>
          </header>

          <div className="grid min-h-0 flex-1 overflow-y-auto lg:grid-cols-[1.05fr_.95fr] lg:overflow-hidden">
            <div className="space-y-5 p-5 sm:p-7 lg:overflow-y-auto lg:border-r lg:border-slate-100">
              <section>
                <p className="mb-3 text-xs font-semibold text-slate-400">Coordonnées</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {contact.telephone && <a href={`tel:${contact.telephone}`} className="flex items-center gap-3 rounded-xl bg-blue-50 px-3 py-3 text-sm font-medium text-blue-700 hover:bg-blue-100"><Phone className="h-4 w-4" />{contact.telephone}</a>}
                  {contact.email && <a href={`mailto:${contact.email}`} className="flex min-w-0 items-center gap-3 rounded-xl bg-slate-50 px-3 py-3 text-sm font-medium text-slate-700 hover:bg-slate-100"><Mail className="h-4 w-4 flex-shrink-0" /><span className="truncate">{contact.email}</span></a>}
                  {contact.site_web && <a href={contact.site_web.startsWith('http') ? contact.site_web : `https://${contact.site_web}`} target="_blank" rel="noopener noreferrer" className="flex min-w-0 items-center gap-3 rounded-xl bg-slate-50 px-3 py-3 text-sm text-blue-700 hover:bg-blue-50"><Globe className="h-4 w-4 flex-shrink-0" /><span className="truncate">{contact.site_web.replace(/^https?:\/\//, '')}</span></a>}
                  {contact.siren_siret && <div className="flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-3 text-sm text-slate-700"><Hash className="h-4 w-4" /><span className="font-mono">{contact.siren_siret}</span></div>}
                  {(contact.adresse || contact.ville) && <div className="flex items-start gap-3 rounded-xl bg-slate-50 px-3 py-3 text-sm text-slate-600 sm:col-span-2"><MapPin className="mt-0.5 h-4 w-4 flex-shrink-0" />{[contact.adresse, [contact.code_postal, contact.ville].filter(Boolean).join(' ')].filter(Boolean).join(', ')}</div>}
                </div>
              </section>

              <section className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 p-4">
                  <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-slate-400"><Building2 className="h-4 w-4" />Entreprise</div>
                  <p className="font-semibold text-slate-800">{contact.entreprise || 'Non renseignée'}</p>
                  <p className="mt-1 text-sm text-slate-500">{contact.secteur_activite || 'Secteur non renseigné'} · {contact.pays}</p>
                </div>
                <div className="rounded-xl border border-slate-200 p-4">
                  <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-slate-400"><UserRound className="h-4 w-4" />Interlocuteur</div>
                  <p className="font-semibold text-slate-800">{displayName || 'Non renseigné'}</p>
                  <p className="mt-1 text-sm text-slate-500">Dernier contact : {contact.derniere_interaction ? new Date(contact.derniere_interaction).toLocaleString('fr-FR') : 'aucun'}</p>
                </div>
              </section>

              {contact.notes_entreprise && <section><p className="mb-3 text-xs font-semibold text-slate-400">Notes entreprise</p><div className="rounded-xl border border-amber-100 bg-amber-50/60 p-4 text-sm leading-relaxed text-slate-700 whitespace-pre-wrap">{contact.notes_entreprise}</div></section>}

              <section>
                <div className="mb-3 flex items-center justify-between"><p className="text-xs font-semibold text-slate-400">Interactions récentes</p><button onClick={() => setShowInteraction(true)} className="text-xs font-semibold text-blue-600 hover:text-blue-800">+ Ajouter</button></div>
                {interactionError && <p className="mb-2 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">{interactionError}</p>}
                {interactions.length ? <div className="space-y-2">{interactions.map(interaction => editingId === interaction.id ? (
                  <div key={interaction.id} className="space-y-3 rounded-xl border border-blue-200 bg-white p-3 text-xs">
                    <div className="flex flex-wrap gap-1.5">{(['Appel', 'Email', 'WhatsApp', 'SMS', 'Facebook', 'Instagram'] as const).map(t => <button key={t} type="button" onClick={() => setDraft(d => ({ ...d, type: t }))} className={`rounded-lg border px-2.5 py-1 font-semibold ${draft.type === t ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>{t}</button>)}</div>
                    <div className="flex flex-wrap gap-1.5">{(['Pas de réponse', 'Répondu', 'Intéressé', 'Non intéressé', 'Relance'] as const).map(r => <button key={r} type="button" onClick={() => setDraft(d => ({ ...d, resultat: d.resultat === r ? '' : r }))} className={`rounded-lg border px-2.5 py-1 font-semibold ${draft.resultat === r ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>{r}</button>)}</div>
                    <MoodPicker value={draft.qualite} onChange={q => setDraft(d => ({ ...d, qualite: q }))} size="sm" />
                    <textarea value={draft.notes} onChange={event => setDraft(d => ({ ...d, notes: event.target.value }))} rows={3} placeholder="Notes" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500" />
                    <div className="flex justify-end gap-2">
                      <button type="button" onClick={() => setEditingId(null)} className="rounded-lg border border-slate-200 px-3 py-1.5 font-semibold text-slate-600 hover:bg-slate-50">Annuler</button>
                      <button type="button" onClick={() => void saveEdit()} disabled={savingInteraction} className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 font-semibold text-white hover:bg-slate-800 disabled:opacity-50"><Check className="h-3.5 w-3.5" />{savingInteraction ? 'Enregistrement…' : 'Enregistrer'}</button>
                    </div>
                  </div>
                ) : (
                  <div key={interaction.id} className="group flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/60 p-3 text-xs">
                    <span className={`flex-shrink-0 rounded border px-2 py-1 font-semibold ${TYPE_COLORS[interaction.type] || 'border-slate-200 bg-white text-slate-600'}`}>{interaction.type}</span>
                    <div className="min-w-0 flex-1"><p className="font-medium text-slate-700">{interaction.resultat || 'Suivi enregistré'}</p>{interaction.notes && <p className="mt-1 whitespace-pre-wrap text-slate-500">{interaction.notes}</p>}<p className="mt-1 text-slate-400">{new Date(interaction.date_heure).toLocaleString('fr-FR')}</p></div>
                    <MoodBadge value={interaction.qualite} />
                    <div className="flex flex-shrink-0 items-center gap-0.5">
                      {canModify && <button type="button" onClick={() => startEdit(interaction)} title="Modifier" aria-label="Modifier l'interaction" className="rounded-lg p-1.5 text-slate-400 hover:bg-blue-50 hover:text-blue-600"><Pencil className="h-3.5 w-3.5" /></button>}
                      {canDelete && <button type="button" onClick={() => void removeInteraction(interaction)} title="Supprimer" aria-label="Supprimer l'interaction" className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-3.5 w-3.5" /></button>}
                    </div>
                  </div>
                ))}</div> : <button onClick={() => setShowInteraction(true)} className="w-full rounded-xl border border-dashed border-slate-300 px-4 py-6 text-sm font-medium text-slate-500 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700">Tracer la première interaction</button>}
              </section>
            </div>

            <aside className="space-y-5 bg-slate-50/50 p-5 sm:p-7 lg:overflow-y-auto">
              <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="mb-3 flex items-center justify-between"><div className="flex items-center gap-2"><Tag className="h-4 w-4 text-blue-600" /><p className="text-xs font-semibold text-slate-500">Classement par tags</p></div>{savingTags && <span className="text-xs text-blue-600">Enregistrement…</span>}</div>
                <div className="flex flex-wrap gap-2">
                  {tagChoices.map(tag => <button key={tag} type="button" disabled={!canModify || savingTags} onClick={() => toggleTag(tag)} className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${tags.includes(tag) ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-700'}`}>{tag}</button>)}
                </div>
                {canModify && <div className="mt-3 flex gap-2"><input value={newTag} onChange={event => setNewTag(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); addCustomTag(); } }} placeholder="Créer un nouveau tag" className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500" /><button type="button" onClick={addCustomTag} disabled={!newTag.trim() || savingTags} aria-label="Ajouter le tag" className="rounded-xl bg-slate-900 p-2.5 text-white hover:bg-slate-700 disabled:opacity-40"><Plus className="h-4 w-4" /></button></div>}
                {tagError && <p className="mt-2 text-xs text-red-600">{tagError}</p>}
              </section>

              {contact.site_web && (contact.pagespeed_mobile !== null || contact.pagespeed_desktop !== null) && <section className="rounded-xl border border-slate-200 bg-white p-4"><p className="mb-3 text-xs font-semibold text-slate-400">PageSpeed</p><div className="flex flex-wrap gap-4">{contact.pagespeed_mobile !== null && <div className="flex items-center gap-2"><Smartphone className="h-4 w-4 text-slate-400" /><span className="text-xs text-slate-500">Mobile</span><PageSpeedBadge score={contact.pagespeed_mobile} /></div>}{contact.pagespeed_desktop !== null && <div className="flex items-center gap-2"><Monitor className="h-4 w-4 text-slate-400" /><span className="text-xs text-slate-500">Desktop</span><PageSpeedBadge score={contact.pagespeed_desktop} /></div>}</div></section>}

              <section className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="mb-3 text-xs font-semibold text-slate-400">Documents ({documents.length})</p>
                {documents.length ? <div className="space-y-2">{documents.map(doc => <div key={doc.id} className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50 p-3"><div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-red-50"><FileText className="h-4 w-4 text-red-500" /></div><div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold text-slate-800">{doc.nom_fichier}</p><p className="text-xs text-slate-400">{fmtSize(doc.taille_octets)}</p></div><button onClick={() => void openPdf(doc)} title="Visualiser" className="rounded-lg p-1.5 text-blue-500 hover:bg-blue-50"><Eye className="h-4 w-4" /></button><button onClick={() => void downloadPdf(doc)} title="Télécharger" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"><Download className="h-4 w-4" /></button></div>)}</div> : <p className="text-sm text-slate-400">Aucun document.</p>}
                {loadingPdf && <div className="mt-3 flex justify-center py-8"><div className="h-6 w-6 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" /></div>}
                {pdfUrl && <div className="mt-3 overflow-hidden rounded-xl border border-slate-200"><div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3 py-2"><span className="min-w-0 flex-1 truncate text-xs font-semibold text-slate-600">{pdfName}</span><button onClick={() => { URL.revokeObjectURL(pdfUrl); setPdfUrl(null); setPdfName(''); }} className="rounded p-1 hover:bg-slate-200"><X className="h-3.5 w-3.5 text-slate-400" /></button></div><iframe src={pdfUrl} title={pdfName} className="h-80 w-full" /></div>}
              </section>
            </aside>
          </div>
        </section>
      </div>

      {showInteraction && <QuickInteractionModal contact={{ ...contact, tags }} onClose={() => setShowInteraction(false)} onSaved={() => { void loadActivity(); onUpdated?.(); }} />}
    </>
  );
}
