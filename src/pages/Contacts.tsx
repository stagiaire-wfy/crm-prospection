import { useEffect, useMemo, useState, useRef } from 'react';
import {
  Plus, Search, X, CreditCard as Edit, Trash2, Phone, Mail, Tag,
  Clock, MapPin, Briefcase, Instagram, Facebook, Linkedin, Twitter,
  ChevronLeft, ChevronRight, List, Map, ChevronUp, ChevronDown as ChevronDownIcon,
  Settings2, Eye, EyeOff, Globe, FileText, Hash, Smartphone, Monitor, RefreshCw,
  Upload, PanelRight, PhoneCall, UserRound, GripVertical,
  SlidersHorizontal,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import PageHeader from '../ui/PageHeader';
import { geocodeAddress, hasAddress } from '../lib/geocode';
import type { Contact } from '../types/database';
import ContactMap from '../components/ContactMap';
import CsvImport from '../components/CsvImport';
import ContactSidePanel from '../components/ContactSidePanel';
import SirenEnrichButton from '../components/SirenEnrichButton';
import type { SirenResult } from '../lib/siren';
import { usePermissions } from '../contexts/PermissionsContext';
import { useBrand } from '../contexts/BrandContext';

const STATUTS = ['Nouveau', 'En cours', 'Converti', 'Perdu'] as const;
const TAGS_DISPONIBLES = ['ChatGPT Ads', 'Client', 'Prospect', 'Partenaire', 'VIP', 'Prioritaire', 'À relancer'];
const PAYS = ['France', 'Israël'] as const;
const SECTEUR_GROUPS: { label: string; secteurs: string[] }[] = [
  {
    label: 'Bâtiment',
    secteurs: [
      'Carreleur', 'Charpentier', 'Chauffagiste', 'Climaticien', 'Constructeur maison individuelle',
      'Couvreur', 'Couvreur zingueur', 'Cuisiniste indépendant', 'Domoticien', 'Élagueur',
      'Électricien', 'Entreprise de rénovation générale', 'Étancheur', 'Façadier',
      'Installateur pompe à chaleur', 'Installateur portail & clôture', 'Isolation maison/combles',
      'Maçon', 'Menuisier extérieur', 'Paysagiste', 'Peintre en bâtiment', 'Pisciniste',
      'Plaquiste', 'Plombier', 'Poseur de fenêtres', 'Rénovation salle de bain', 'Serrurier',
      'Solier / Poseur de sol', 'Terrassier', 'Vérandaliste',
    ],
  },
  {
    label: 'Autres secteurs',
    secteurs: [
      'Agriculture', 'Alimentation & Restauration', 'Automobile', 'Autre', 'Banque & Finance',
      'Commerce & Distribution', 'Conseil & Services', 'Courtier en énergie', 'Droit & Juridique',
      'Éducation & Formation', 'Énergie', 'High-Tech & Informatique', 'Hôtellerie & Tourisme',
      'Immobilier', 'Industrie & Manufacturing', 'Logistique & Transport', 'Médias & Communication',
      'Santé & Pharmacie', 'Télécommunications', 'Textile & Mode',
    ],
  },
];

function findSecteurGroupe(secteur: string): string {
  return SECTEUR_GROUPS.find(g => g.secteurs.includes(secteur))?.label || SECTEUR_GROUPS[0].label;
}

const PAGE_SIZE = 10;

// Vue mémorisée (recherche, filtres, tri, page) pour la retrouver après un retour en arrière.
const VIEW_KEY = 'crm-contacts-view';
type SavedView = { q?: string; statut?: string; interet?: string; tag?: string; pays?: string; secteur?: string; contacted?: 'all' | 'today' | 'not_today'; mobile?: boolean; doc?: 'all' | 'with' | 'without'; tab?: 'list' | 'map'; sortKey?: string; sortDir?: string; page?: number };
const loadView = (): SavedView => { try { return JSON.parse(sessionStorage.getItem(VIEW_KEY) || '{}') as SavedView; } catch { return {}; } };

type SortKey = 'nom' | 'prenom' | 'entreprise' | 'statut' | 'interet' | 'pays' | 'secteur_activite' | 'tags' | 'derniere_interaction' | 'created_at';
type SortDir = 'asc' | 'desc';

type ColumnDef = {
  key: string;
  label: string;
  defaultVisible: boolean;
};

const ALL_COLUMNS: ColumnDef[] = [
  { key: 'contact', label: 'Contact', defaultVisible: true },
  { key: 'statut', label: 'Statut', defaultVisible: true },
  { key: 'interet', label: 'Intérêt', defaultVisible: true },
  { key: 'pays', label: 'Pays', defaultVisible: false },
  { key: 'entreprise', label: 'Nom du contact', defaultVisible: false },
  { key: 'secteur', label: 'Secteur', defaultVisible: true },
  { key: 'coordonnees', label: 'Coordonnées', defaultVisible: true },
  { key: 'reseaux', label: 'Réseaux sociaux', defaultVisible: false },
  { key: 'adresse', label: 'Adresse', defaultVisible: false },
  { key: 'site_web', label: 'Site web', defaultVisible: false },
  { key: 'siren_siret', label: 'SIREN/SIRET', defaultVisible: false },
  { key: 'pagespeed', label: 'PageSpeed', defaultVisible: false },
  { key: 'tags', label: 'Tags', defaultVisible: false },
  { key: 'derniere_interaction', label: 'Dernière interaction', defaultVisible: true },
  { key: 'created_at', label: 'Ajouté le', defaultVisible: false },
  { key: 'documents', label: 'Documents', defaultVisible: false },
];

const emptyForm = {
  prenom: '', nom: '', email: '', telephone: '', entreprise: '',
  adresse: '', ville: '', code_postal: '',
  tags: [] as string[],
  statut: 'Nouveau' as Contact['statut'],
  interet: '' as Contact['interet'],
  pays: 'France' as Contact['pays'],
  secteur_activite: '', instagram: '', facebook: '', linkedin: '', twitter: '',
  siren_siret: '', notes_entreprise: '', site_web: '',
  pagespeed_mobile: null as number | null,
  pagespeed_desktop: null as number | null,
};

const getPersonName = (contact: Pick<Contact, 'prenom' | 'nom'>) =>
  [contact.prenom, contact.nom].filter(Boolean).join(' ').trim();

const normalizeName = (value: string) => value.trim().toLocaleLowerCase('fr-FR');

const getCompanyInitials = (company: string) => {
  const words = company.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  return `${words[0][0] || ''}${words.length > 1 ? words[words.length - 1][0] || '' : ''}`.toUpperCase();
};

function SortIcon({ col, sortKey, sortDir }: { col: SortKey; sortKey: SortKey; sortDir: SortDir }) {
  if (col !== sortKey) return <span className="ml-1 text-slate-300 opacity-60"><ChevronUp className="w-3 h-3 inline" /></span>;
  return sortDir === 'asc'
    ? <ChevronUp className="w-3 h-3 inline ml-1 text-blue-600" />
    : <ChevronDownIcon className="w-3 h-3 inline ml-1 text-blue-600" />;
}

type ContactsProps = {
  onOpenContact?: (id: string) => void;
  editTarget?: Contact | null;
  onEditTargetHandled?: () => void;
  profileId?: string;
};

export default function Contacts({ onOpenContact, editTarget, onEditTargetHandled, profileId }: ContactsProps = {}) {
  const { canModify, canDelete } = usePermissions();
  const { brand } = useBrand();
  const [contacts, setContacts] = useState<Contact[]>([]);
  const viewSig = useRef<string | null>(null);
  const [filteredContacts, setFilteredContacts] = useState<Contact[]>([]);
  const [loading, setLoading] = useState(true);
  const savedView = useRef<SavedView>(loadView()).current;
  const [searchTerm, setSearchTerm] = useState(savedView.q ?? '');
  const [filterStatut, setFilterStatut] = useState(savedView.statut ?? '');
  const [filterInteret, setFilterInteret] = useState(savedView.interet ?? '');
  const [filterTag, setFilterTag] = useState(savedView.tag ?? '');
  const [filterPays, setFilterPays] = useState(savedView.pays ?? '');
  const [filterSecteur, setFilterSecteur] = useState(savedView.secteur ?? '');
  const [filterContacted, setFilterContacted] = useState<'all' | 'today' | 'not_today'>(savedView.contacted ?? 'all');
  const [filterMobile, setFilterMobile] = useState(savedView.mobile ?? false);
  const [filterDocument, setFilterDocument] = useState<'all' | 'with' | 'without'>(savedView.doc ?? 'all');
  const [contactsWithDocs, setContactsWithDocs] = useState<Set<string>>(new Set());
  const [showModal, setShowModal] = useState(false);
  const [showCsvImport, setShowCsvImport] = useState(false);
  const [sidePanelContact, setSidePanelContact] = useState<Contact | null>(null);
  const [editingContact, setEditingContact] = useState<Contact | null>(null);
  const [currentPage, setCurrentPage] = useState(savedView.page ?? 1);
  const [activeTab, setActiveTab] = useState<'list' | 'map'>(savedView.tab ?? 'list');
  const [showFilters, setShowFilters] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>((savedView.sortKey as SortKey) ?? 'created_at');
  const [sortDir, setSortDir] = useState<SortDir>((savedView.sortDir as SortDir) ?? 'desc');
  const [visibleCols, setVisibleCols] = useState<Set<string>>(
    () => {
      const defaults = ALL_COLUMNS.filter(c => c.defaultVisible).map(c => c.key);
      try {
        const saved = JSON.parse(localStorage.getItem(`crm-contact-visible-columns-v2:${profileId || 'default'}`) || '[]') as string[];
        const valid = saved.filter(key => ALL_COLUMNS.some(column => column.key === key));
        return new Set(valid.length ? valid : defaults);
      } catch { return new Set(defaults); }
    }
  );
  const [columnOrder, setColumnOrder] = useState<string[]>(ALL_COLUMNS.map(column => column.key));
  const [draggedColumn, setDraggedColumn] = useState<string | null>(null);
  const [showColPanel, setShowColPanel] = useState(false);
  const colPanelRef = useRef<HTMLDivElement>(null);
  const [formData, setFormData] = useState({ ...emptyForm });
  const [secteurGroupe, setSecteurGroupe] = useState(SECTEUR_GROUPS[0].label);
  const availableTags = useMemo(() => Array.from(new Set([
    ...TAGS_DISPONIBLES,
    ...contacts.flatMap(contact => contact.tags || []),
  ].map(tag => tag.trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'fr')), [contacts]);

  useEffect(() => { loadContacts(); }, [brand.id]);

  useEffect(() => {
    const storageKey = `crm-contact-column-order:${profileId || 'default'}`;
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || '[]') as string[];
      const valid = saved.filter(key => ALL_COLUMNS.some(column => column.key === key));
      const missing = ALL_COLUMNS.map(column => column.key).filter(key => !valid.includes(key));
      if (valid.length) setColumnOrder([...valid, ...missing]);
    } catch { /* Preference invalide: ordre par defaut. */ }
  }, [profileId]);

  useEffect(() => {
    localStorage.setItem(`crm-contact-column-order:${profileId || 'default'}`, JSON.stringify(columnOrder));
  }, [columnOrder, profileId]);

  useEffect(() => {
    localStorage.setItem(`crm-contact-visible-columns-v2:${profileId || 'default'}`, JSON.stringify([...visibleCols]));
  }, [visibleCols, profileId]);

  useEffect(() => {
    if (editTarget && canModify) {
      handleEdit(editTarget);
      onEditTargetHandled?.();
    }
  }, [editTarget]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (colPanelRef.current && !colPanelRef.current.contains(e.target as Node)) setShowColPanel(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  useEffect(() => {
    let filtered = [...contacts];
    if (searchTerm) {
      const t = searchTerm.toLowerCase().trim();
      const digits = t.replace(/\D/g, '');
      const searchDigits = t.replace(/[\s.\-()+]/g, '').length > 0 && /^[\d\s.\-()+]+$/.test(t) ? digits.replace(/^(33|0033)/, '') .replace(/^0/, '') : '';
      filtered = filtered.filter(c =>
        (searchDigits.length >= 2 && (c.telephone || '').replace(/\D/g, '').includes(searchDigits)) ||
        c.prenom.toLowerCase().includes(t) || c.nom.toLowerCase().includes(t) ||
        c.email.toLowerCase().includes(t) || c.entreprise.toLowerCase().includes(t) ||
        (c.secteur_activite || '').toLowerCase().includes(t) ||
        (c.ville || '').toLowerCase().includes(t)
      );
    }
    if (filterStatut) filtered = filtered.filter(c => c.statut === filterStatut);
    if (filterInteret) filtered = filtered.filter(c => c.interet === filterInteret);
    if (filterTag) filtered = filtered.filter(c => c.tags.includes(filterTag));
    if (filterPays) filtered = filtered.filter(c => c.pays === filterPays);
    if (filterSecteur) filtered = filtered.filter(c => c.secteur_activite === filterSecteur);
    const todayStr = new Date().toISOString().split('T')[0];
    if (filterContacted === 'today') filtered = filtered.filter(c => c.derniere_interaction?.startsWith(todayStr));
    if (filterContacted === 'not_today') filtered = filtered.filter(c => !c.derniere_interaction?.startsWith(todayStr));
    if (filterMobile) filtered = filtered.filter(c => c.telephone && isMobileNumber(c.telephone));
    if (filterDocument === 'with') filtered = filtered.filter(c => contactsWithDocs.has(c.id));
    if (filterDocument === 'without') filtered = filtered.filter(c => !contactsWithDocs.has(c.id));

    filtered.sort((a, b) => {
      let av: string | number = '';
      let bv: string | number = '';
      if (sortKey === 'nom') { av = a.nom; bv = b.nom; }
      else if (sortKey === 'prenom') { av = a.prenom; bv = b.prenom; }
      else if (sortKey === 'entreprise') { av = a.entreprise || ''; bv = b.entreprise || ''; }
      else if (sortKey === 'statut') { av = a.statut; bv = b.statut; }
      else if (sortKey === 'interet') { av = a.interet || ''; bv = b.interet || ''; }
      else if (sortKey === 'pays') { av = a.pays; bv = b.pays; }
      else if (sortKey === 'secteur_activite') { av = a.secteur_activite || ''; bv = b.secteur_activite || ''; }
      else if (sortKey === 'tags') { av = (a.tags || []).join(' '); bv = (b.tags || []).join(' '); }
      else if (sortKey === 'derniere_interaction') { av = a.derniere_interaction || ''; bv = b.derniere_interaction || ''; }
      else if (sortKey === 'created_at') { av = a.created_at; bv = b.created_at; }
      if (av < bv) return sortDir === 'asc' ? -1 : 1;
      if (av > bv) return sortDir === 'asc' ? 1 : -1;
      return 0;
    });

    setFilteredContacts(filtered);
    // Retour en page 1 uniquement si la recherche, un filtre ou le tri a changé (pas au rechargement des données).
    const sig = JSON.stringify([searchTerm, filterStatut, filterInteret, filterTag, filterPays, filterSecteur, filterContacted, filterMobile, filterDocument, sortKey, sortDir]);
    if (viewSig.current !== null && viewSig.current !== sig) setCurrentPage(1);
    viewSig.current = sig;
  }, [searchTerm, filterStatut, filterInteret, filterTag, filterPays, filterSecteur, filterContacted, filterMobile, filterDocument, contacts, contactsWithDocs, sortKey, sortDir]);

  const isMobileNumber = (tel: string) => {
    const clean = tel.replace(/[\s.\-()]/g, '');
    return /^(\+336|\+337|06|07)/.test(clean);
  };

  const loadContacts = async () => {
    try {
      const [{ data, error }, { data: docs }] = await Promise.all([
        supabase.from('contacts').select('*').eq('brand_id', brand.id).order('created_at', { ascending: false }),
        supabase.from('contact_documents').select('contact_id').eq('brand_id', brand.id),
      ]);
      if (error) throw error;
      setContacts(data || []);
      setContactsWithDocs(new Set((docs || []).map((d: { contact_id: string }) => d.contact_id)));
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  };

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortKey(key); setSortDir('asc'); }
  };

  const toggleCol = (key: string) => {
    setVisibleCols(prev => {
      const next = new Set(prev);
      if (next.has(key)) { if (next.size > 1) next.delete(key); }
      else next.add(key);
      return next;
    });
  };

  const moveColumn = (key: string, direction: -1 | 1) => {
    setColumnOrder(previous => {
      const index = previous.indexOf(key);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= previous.length) return previous;
      const next = [...previous];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const dropColumnBefore = (targetKey: string) => {
    if (!draggedColumn || draggedColumn === targetKey) return setDraggedColumn(null);
    setColumnOrder(previous => {
      const next = previous.filter(key => key !== draggedColumn);
      const targetIndex = next.indexOf(targetKey);
      next.splice(targetIndex < 0 ? next.length : targetIndex, 0, draggedColumn);
      return next;
    });
    setDraggedColumn(null);
  };

  const resetColumnOrder = () => setColumnOrder(ALL_COLUMNS.map(column => column.key));

  const resetForm = () => { setFormData({ ...emptyForm }); setEditingContact(null); setSecteurGroupe(SECTEUR_GROUPS[0].label); };

  // Crée le point sur la carte à partir de l'adresse saisie (en arrière-plan, sans bloquer l'enregistrement).
  const placeOnMap = async (id: string, address: Parameters<typeof geocodeAddress>[0]) => {
    const coords = await geocodeAddress(address);
    if (coords) { await supabase.from('contacts').update(coords).eq('id', id); loadContacts(); }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (brand.code === 'webfityou' && formData.pays === 'Israël') {
        throw new Error('Les contacts Israël doivent être créés dans l’espace Epiderme AI.');
      }
      const payload = { ...formData, brand_id: brand.id };
      if (editingContact) {
        const oldAddr = [editingContact.adresse, editingContact.code_postal, editingContact.ville].join('');
        const newAddr = [formData.adresse, formData.code_postal, formData.ville].join('');
        if (oldAddr !== newAddr) { (payload as any).latitude = null; (payload as any).longitude = null; }
        await supabase.from('contacts').update(payload).eq('id', editingContact.id);
        if ((payload as any).latitude === null && hasAddress(formData)) void placeOnMap(editingContact.id, formData);
      } else {
        const { data: created } = await supabase.from('contacts').insert([payload]).select('id').single();
        if (created?.id && hasAddress(formData)) void placeOnMap(created.id, formData);
      }
      setShowModal(false); resetForm(); loadContacts();
    } catch (err) { console.error(err); }
  };

  const handleEdit = (c: Contact) => {
    if (!canModify) return;
    setEditingContact(c);
    setFormData({
      prenom: c.prenom, nom: c.nom, email: c.email, telephone: c.telephone,
      entreprise: c.entreprise, adresse: c.adresse || '', ville: c.ville || '',
      code_postal: c.code_postal || '', tags: c.tags, statut: c.statut, pays: c.pays,
      interet: c.interet || '',
      secteur_activite: c.secteur_activite, instagram: c.instagram, facebook: c.facebook,
      linkedin: c.linkedin, twitter: c.twitter,
      siren_siret: c.siren_siret || '', notes_entreprise: c.notes_entreprise || '',
      site_web: c.site_web || '',
      pagespeed_mobile: c.pagespeed_mobile ?? null,
      pagespeed_desktop: c.pagespeed_desktop ?? null,
    });
    setSecteurGroupe(findSecteurGroupe(c.secteur_activite));
    setShowModal(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Supprimer ce contact ?')) return;
    await supabase.from('contacts').delete().eq('id', id);
    loadContacts();
  };

  const [addedToCallList, setAddedToCallList] = useState<Set<string>>(new Set());

  const addToCallList = async (contactId: string) => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data: existing } = await supabase
        .from('liste_appels')
        .select('id')
        .eq('user_id', user.id)
        .eq('contact_id', contactId)
        .neq('statut', 'traite')
        .maybeSingle();
      if (existing) {
        setAddedToCallList(prev => new Set(prev).add(contactId));
        return;
      }
      const { data: maxRow } = await supabase
        .from('liste_appels')
        .select('ordre')
        .eq('user_id', user.id)
        .order('ordre', { ascending: false })
        .limit(1)
        .maybeSingle();
      const nextOrdre = (maxRow?.ordre ?? -1) + 1;
      await supabase.from('liste_appels').insert([{
        user_id: user.id,
        contact_id: contactId,
        ordre: nextOrdre,
        notes_prep: '',
        statut: 'en_attente',
      }]);
      setAddedToCallList(prev => new Set(prev).add(contactId));
      setTimeout(() => setAddedToCallList(prev => { const n = new Set(prev); n.delete(contactId); return n; }), 2000);
    } catch (err) { console.error(err); }
  };

  const toggleTag = (tag: string) => {
    setFormData(prev => ({
      ...prev,
      tags: prev.tags.includes(tag) ? prev.tags.filter(t => t !== tag) : [...prev.tags, tag],
    }));
  };

  const getStatutColor = (s: string) => ({
    'Nouveau': 'bg-blue-50 text-blue-700',
    'En cours': 'bg-amber-50 text-amber-700',
    'Converti': 'bg-emerald-50 text-emerald-700',
    'Perdu': 'bg-red-50 text-red-700',
  }[s] || 'bg-slate-100 text-slate-700');

  const getInteretColor = (value: Contact['interet']) => ({
    '': 'bg-slate-50 text-slate-500',
    'Intéressé': 'bg-emerald-50 text-emerald-700',
    'Non intéressé': 'bg-red-50 text-red-700',
  }[value]);

  const getPaysFlag = (p: string) => ({ 'France': '🇫🇷', 'Israël': '🇮🇱' }[p] || '');
  const fmtDate = (d: string | null) => d ? new Date(d).toLocaleDateString('fr-FR') : '—';

  const advancedCount = [filterStatut, filterInteret, filterPays, filterSecteur, filterTag, filterMobile, filterDocument !== 'all'].filter(Boolean).length;
  const totalPages = Math.max(1, Math.ceil(filteredContacts.length / PAGE_SIZE));
  useEffect(() => {
    // filteredContacts est calculé après le chargement : tant qu'il est vide, on ne touche pas à la page restaurée.
    if (!loading && filteredContacts.length > 0 && currentPage > totalPages) setCurrentPage(totalPages);
  }, [loading, currentPage, totalPages, filteredContacts.length]);
  useEffect(() => {
    if (loading) return;
    const view: SavedView = { q: searchTerm, statut: filterStatut, interet: filterInteret, tag: filterTag, pays: filterPays, secteur: filterSecteur, contacted: filterContacted, mobile: filterMobile, doc: filterDocument, tab: activeTab, sortKey, sortDir, page: currentPage };
    sessionStorage.setItem(VIEW_KEY, JSON.stringify(view));
  }, [loading, searchTerm, filterStatut, filterInteret, filterTag, filterPays, filterSecteur, filterContacted, filterMobile, filterDocument, activeTab, sortKey, sortDir, currentPage]);
  const paginated = filteredContacts.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const hasFilters = searchTerm || filterStatut || filterInteret || filterTag || filterPays || filterSecteur || filterContacted !== 'all' || filterMobile || filterDocument !== 'all';
  const todayStr = new Date().toISOString().split('T')[0];
  const contactedTodayIds = new Set(contacts.filter(c => c.derniere_interaction?.startsWith(todayStr)).map(c => c.id));

  const SortTh = ({ col, label, columnKey }: { col: SortKey; label: string; columnKey: string }) => (
    <th
      draggable
      onDragStart={() => setDraggedColumn(columnKey)}
      onDragEnd={() => setDraggedColumn(null)}
      onDragOver={event => event.preventDefault()}
      onDrop={() => dropColumnBefore(columnKey)}
      title="Cliquer pour trier · glisser pour déplacer la colonne"
      className={`group px-4 py-2.5 text-left text-xs font-medium text-slate-500 cursor-grab active:cursor-grabbing hover:bg-slate-100 select-none whitespace-nowrap ${draggedColumn && draggedColumn !== columnKey ? 'border-l-2 border-transparent hover:border-blue-500 hover:bg-blue-50' : ''} ${draggedColumn === columnKey ? 'opacity-40' : ''}`}
      onClick={() => handleSort(col)}
    >
      <GripVertical className="mr-0.5 -ml-1.5 inline h-3 w-3 text-slate-300 group-hover:text-slate-500" />{label}<SortIcon col={col} sortKey={sortKey} sortDir={sortDir} />
    </th>
  );

  const renderColumnHeader = (key: string) => {
    if (!visibleCols.has(key)) return null;
    switch (key) {
      case 'contact': return <SortTh key={key} columnKey={key} col="entreprise" label="Entreprise" />;
      case 'statut': return <SortTh key={key} columnKey={key} col="statut" label="Statut" />;
      case 'interet': return <SortTh key={key} columnKey={key} col="interet" label="Intérêt" />;
      case 'pays': return <SortTh key={key} columnKey={key} col="pays" label="Pays" />;
      case 'entreprise': return <SortTh key={key} columnKey={key} col="nom" label="Nom du contact" />;
      case 'secteur': return <SortTh key={key} columnKey={key} col="secteur_activite" label="Secteur" />;
      case 'tags': return <SortTh key={key} columnKey={key} col="tags" label="Tags" />;
      case 'derniere_interaction': return <SortTh key={key} columnKey={key} col="derniere_interaction" label="Dernière interaction" />;
      case 'created_at': return <SortTh key={key} columnKey={key} col="created_at" label="Ajouté le" />;
      default: {
        const label = ALL_COLUMNS.find(column => column.key === key)?.label || key;
        return <th key={key} draggable onDragStart={() => setDraggedColumn(key)} onDragEnd={() => setDraggedColumn(null)} onDragOver={event => event.preventDefault()} onDrop={() => dropColumnBefore(key)}
          title="Glisser pour déplacer la colonne"
          className={`group px-4 py-2.5 text-left text-xs font-medium text-slate-500 whitespace-nowrap cursor-grab active:cursor-grabbing hover:bg-slate-100 ${draggedColumn && draggedColumn !== key ? 'border-l-2 border-transparent hover:border-blue-500 hover:bg-blue-50' : ''} ${draggedColumn === key ? 'opacity-40' : ''}`}><GripVertical className="mr-0.5 -ml-1.5 inline h-3 w-3 text-slate-300 group-hover:text-slate-500" />{label}</th>;
      }
    }
  };

  const renderContactCell = (c: Contact, key: string) => {
    if (!visibleCols.has(key)) return null;
    switch (key) {
      case 'contact': return <td key={key} className="px-4 py-3 whitespace-nowrap"><div className="flex items-center gap-2.5"><div className="relative flex-shrink-0"><div className="w-8 h-8 rounded-full bg-slate-900 flex items-center justify-center text-white text-xs font-semibold">{getCompanyInitials(c.entreprise || getPersonName(c))}</div>{contactedTodayIds.has(c.id) && <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-emerald-500 border-2 border-white rounded-full" title="Contacté aujourd'hui" />}</div><p className="font-semibold text-slate-900">{c.entreprise || getPersonName(c) || 'Entreprise non renseignée'}</p></div></td>;
      case 'statut': return <td key={key} className="px-4 py-3 whitespace-nowrap"><span className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium ${getStatutColor(c.statut)}`}>{c.statut}</span></td>;
      case 'interet': return <td key={key} className="px-4 py-3 whitespace-nowrap"><span className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium ${getInteretColor(c.interet)}`}>{c.interet || 'À qualifier'}</span></td>;
      case 'pays': return <td key={key} className="px-4 py-3 whitespace-nowrap text-sm text-slate-600">{getPaysFlag(c.pays)} {c.pays}</td>;
      case 'entreprise': return <td key={key} className="px-4 py-3 whitespace-nowrap">{getPersonName(c) && normalizeName(getPersonName(c)) !== normalizeName(c.entreprise || '') ? <div className="flex items-center gap-1.5 text-sm text-slate-700"><UserRound className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" /><span className="truncate max-w-32">{getPersonName(c)}</span></div> : <span className="text-slate-300 text-xs">—</span>}</td>;
      case 'secteur': return <td key={key} className="px-4 py-3 whitespace-nowrap">{c.secteur_activite ? <div className="flex items-center gap-1.5 text-sm text-slate-600"><Briefcase className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" /><span className="truncate max-w-36">{c.secteur_activite}</span></div> : <span className="text-slate-300 text-xs">—</span>}</td>;
      case 'coordonnees': return <td key={key} className="px-4 py-3"><div className="space-y-0.5">{c.email && <div className="flex items-center gap-1 text-xs text-slate-600"><Mail className="w-3 h-3 text-slate-400" /><span className="truncate max-w-36">{c.email}</span></div>}{c.telephone && <div className="flex items-center gap-1 text-xs text-slate-600"><Phone className="w-3 h-3 text-slate-400" />{c.telephone}</div>}</div></td>;
      case 'reseaux': return <td key={key} className="px-4 py-3 whitespace-nowrap"><div className="flex items-center gap-1.5">{c.instagram && <a href={`https://instagram.com/${c.instagram}`} target="_blank" rel="noopener noreferrer" className="text-pink-500 hover:text-pink-700"><Instagram className="w-3.5 h-3.5" /></a>}{c.facebook && <a href={`https://facebook.com/${c.facebook}`} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:text-blue-800"><Facebook className="w-3.5 h-3.5" /></a>}{c.linkedin && <a href={`https://linkedin.com/in/${c.linkedin}`} target="_blank" rel="noopener noreferrer" className="text-blue-700 hover:text-blue-900"><Linkedin className="w-3.5 h-3.5" /></a>}{c.twitter && <a href={`https://twitter.com/${c.twitter}`} target="_blank" rel="noopener noreferrer" className="text-sky-500 hover:text-sky-700"><Twitter className="w-3.5 h-3.5" /></a>}{!c.instagram && !c.facebook && !c.linkedin && !c.twitter && <span className="text-slate-300 text-xs">—</span>}</div></td>;
      case 'adresse': return <td key={key} className="px-4 py-3">{(c.adresse || c.ville) ? <div className="flex items-start gap-1 text-xs text-slate-600"><MapPin className="w-3 h-3 text-slate-400 mt-0.5 flex-shrink-0" /><div>{c.adresse && <div className="truncate max-w-32">{c.adresse}</div>}{(c.code_postal || c.ville) && <div>{[c.code_postal, c.ville].filter(Boolean).join(' ')}</div>}</div></div> : <span className="text-slate-300 text-xs">—</span>}</td>;
      case 'site_web': return <td key={key} className="px-4 py-3 whitespace-nowrap">{c.site_web ? <a href={c.site_web.startsWith('http') ? c.site_web : `https://${c.site_web}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 max-w-36 truncate"><Globe className="w-3 h-3 flex-shrink-0" /><span className="truncate">{c.site_web.replace(/^https?:\/\//, '')}</span></a> : <span className="text-slate-300 text-xs">—</span>}</td>;
      case 'siren_siret': return <td key={key} className="px-4 py-3 whitespace-nowrap">{c.siren_siret ? <div className="flex items-center gap-1 text-xs text-slate-600"><Hash className="w-3 h-3 text-slate-400 flex-shrink-0" /><span className="font-mono">{c.siren_siret}</span></div> : <span className="text-slate-300 text-xs">—</span>}</td>;
      case 'pagespeed': return <td key={key} className="px-4 py-3 whitespace-nowrap">{(c.pagespeed_mobile !== null || c.pagespeed_desktop !== null) ? <div className="flex items-center gap-2">{c.pagespeed_mobile !== null && <div className="flex items-center gap-1" title="Mobile"><Smartphone className="w-3 h-3 text-slate-400" /><PageSpeedBadge score={c.pagespeed_mobile} /></div>}{c.pagespeed_desktop !== null && <div className="flex items-center gap-1" title="Desktop"><Monitor className="w-3 h-3 text-slate-400" /><PageSpeedBadge score={c.pagespeed_desktop} /></div>}</div> : <span className="text-slate-300 text-xs">—</span>}</td>;
      case 'tags': return <td key={key} className="px-4 py-3 whitespace-nowrap"><div className="flex gap-1">{c.tags.slice(0, 2).map((tag, index) => <span key={index} className="px-1.5 py-0.5 bg-slate-100 text-slate-600 rounded text-xs">{tag}</span>)}{c.tags.length > 2 && <span className="px-1.5 py-0.5 bg-slate-100 text-slate-500 rounded text-xs">+{c.tags.length - 2}</span>}</div></td>;
      case 'derniere_interaction': return <td key={key} className="px-4 py-3 whitespace-nowrap text-xs text-slate-500"><div className="flex items-center gap-1"><Clock className="w-3 h-3" />{fmtDate(c.derniere_interaction)}</div></td>;
      case 'created_at': return <td key={key} className="px-4 py-3 whitespace-nowrap text-xs text-slate-500">{fmtDate(c.created_at)}</td>;
      case 'documents': return <td key={key} className="px-4 py-3 whitespace-nowrap">{contactsWithDocs.has(c.id) ? <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-full text-xs font-semibold"><FileText className="w-3 h-3" /> Oui</span> : <span className="text-slate-300 text-xs">—</span>}</td>;
      default: return null;
    }
  };

  if (loading) return <div className="flex items-center justify-center h-64"><div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" /></div>;

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      {/* En-tête */}
      <PageHeader
        title="Contacts"
        subtitle={`${filteredContacts.length}${hasFilters ? ` sur ${contacts.length}` : ''} contact${filteredContacts.length > 1 ? 's' : ''}`}
        actions={<>
          <button onClick={() => setShowCsvImport(true)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50">
            <Upload className="h-4 w-4" />Importer
          </button>
          <button onClick={() => { resetForm(); setShowModal(true); }} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800">
            <Plus className="h-4 w-4" />Nouveau contact
          </button>
        </>}
      />

      {/* Recherche et filtres */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-56 flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input type="text" placeholder="Rechercher un nom, une entreprise, un email, un téléphone…" value={searchTerm} onChange={e => setSearchTerm(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm placeholder:text-slate-400 focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-200" />
          </div>
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-sm">
            {([['all', 'Tous'], ['not_today', 'À contacter'], ['today', 'Contactés auj.']] as const).map(([value, label]) => (
              <button key={value} onClick={() => setFilterContacted(value)} className={`rounded-md px-3 py-1.5 font-medium transition-colors ${filterContacted === value ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900'}`}>{label}</button>
            ))}
          </div>
          <button onClick={() => setShowFilters(o => !o)} className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors ${showFilters || advancedCount ? 'border-slate-900 text-slate-900' : 'border-slate-300 text-slate-700 hover:bg-slate-50'}`}>
            <SlidersHorizontal className="h-4 w-4" />Filtres{advancedCount > 0 && <span className="rounded-full bg-slate-900 px-1.5 text-[11px] leading-5 text-white">{advancedCount}</span>}
          </button>
        </div>

        {showFilters && (
          <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-4">
            {([
              ['Statut', filterStatut, setFilterStatut, STATUTS.map(v => [v, v])],
              ['Intérêt', filterInteret, setFilterInteret, [['Intéressé', 'Intéressé'], ['Non intéressé', 'Non intéressé']]],
              ['Pays', filterPays, setFilterPays, PAYS.map(v => [v, `${getPaysFlag(v)} ${v}`])],
              ['Tag', filterTag, setFilterTag, availableTags.map(v => [v, v])],
            ] as [string, string, (v: string) => void, string[][]][]).map(([label, value, set, options]) => (
              <label key={label} className="block"><span className="mb-1 block text-[13px] font-medium text-slate-700">{label}</span>
                <select value={value} onChange={e => set(e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-200">
                  <option value="">Tous</option>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </label>
            ))}
            <label className="block sm:col-span-2"><span className="mb-1 block text-[13px] font-medium text-slate-700">Secteur</span>
              <select value={filterSecteur} onChange={e => setFilterSecteur(e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-200">
                <option value="">Tous les secteurs</option>
                {SECTEUR_GROUPS.map(g => <optgroup key={g.label} label={g.label}>{g.secteurs.map(sec => <option key={sec} value={sec}>{sec}</option>)}</optgroup>)}
              </select>
            </label>
            <label className="block"><span className="mb-1 block text-[13px] font-medium text-slate-700">Documents</span>
              <select value={filterDocument} onChange={e => setFilterDocument(e.target.value as 'all' | 'with' | 'without')} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-200">
                <option value="all">Tous</option><option value="with">Avec document</option><option value="without">Sans document</option>
              </select>
            </label>
            <label className="flex items-end gap-2 pb-2 text-sm text-slate-700"><input type="checkbox" checked={filterMobile} onChange={e => setFilterMobile(e.target.checked)} className="h-4 w-4 rounded border-slate-300" />Numéro de portable uniquement</label>
          </div>
        )}

        {hasFilters && (
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              filterStatut && ['Statut', filterStatut, () => setFilterStatut('')],
              filterInteret && ['Intérêt', filterInteret, () => setFilterInteret('')],
              filterPays && ['Pays', filterPays, () => setFilterPays('')],
              filterSecteur && ['Secteur', filterSecteur, () => setFilterSecteur('')],
              filterTag && ['Tag', filterTag, () => setFilterTag('')],
              filterMobile && ['', 'Portable', () => setFilterMobile(false)],
              filterDocument !== 'all' && ['', filterDocument === 'with' ? 'Avec document' : 'Sans document', () => setFilterDocument('all')],
            ].filter(Boolean).map(chip => { const [label, value, clear] = chip as [string, string, () => void]; return (
              <button key={label + value} onClick={clear} className="inline-flex items-center gap-1 rounded-full bg-slate-100 py-1 pl-2.5 pr-1.5 text-xs text-slate-700 hover:bg-slate-200">{label && <span className="text-slate-400">{label}</span>}{value}<X className="h-3 w-3 text-slate-400" /></button>
            ); })}
            <button onClick={() => { setSearchTerm(''); setFilterStatut(''); setFilterInteret(''); setFilterTag(''); setFilterPays(''); setFilterSecteur(''); setFilterContacted('all'); setFilterMobile(false); setFilterDocument('all'); }} className="px-2 py-1 text-xs text-slate-500 hover:text-slate-900">Tout effacer</button>
          </div>
        )}
      </div>

      {/* Tab + Column toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
          {(['list', 'map'] as const).map(tab => (
            <button key={tab} onClick={() => setActiveTab(tab)}
              className={`flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors ${activeTab === tab ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900'}`}
            >
              {tab === 'list' ? <><List className="w-3.5 h-3.5" />Liste</> : <><Map className="w-3.5 h-3.5" />Carte</>}
            </button>
          ))}
        </div>
        {activeTab === 'list' && (
          <div className="relative" ref={colPanelRef}>
            <button
              onClick={() => setShowColPanel(o => !o)}
              className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              <Settings2 className="w-4 h-4 text-slate-500" />
              Colonnes
              <span className="text-xs bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded-full font-semibold">{visibleCols.size}</span>
            </button>
            {showColPanel && (
              <div className="absolute right-0 top-full mt-2 w-72 bg-white border border-slate-200 rounded-xl shadow-sm z-50 overflow-hidden">
                <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-100">
                  <div><p className="text-xs font-semibold text-slate-500 ">Ordre des colonnes</p><p className="mt-0.5 text-[10px] text-slate-400">Glissez ou utilisez les flèches</p></div>
                  <button onClick={resetColumnOrder} className="text-[10px] font-semibold text-blue-600 hover:text-blue-800">Réinitialiser</button>
                </div>
                <div className="max-h-[430px] overflow-y-auto p-1.5">
                  {columnOrder.map((key, index) => {
                    const col = ALL_COLUMNS.find(column => column.key === key)!;
                    return (
                      <div key={col.key} draggable
                        onDragStart={() => setDraggedColumn(col.key)}
                        onDragEnd={() => setDraggedColumn(null)}
                        onDragOver={event => event.preventDefault()}
                        onDrop={() => dropColumnBefore(col.key)}
                        className={`flex items-center gap-1 rounded-lg px-1.5 py-1.5 text-sm transition-colors ${draggedColumn === col.key ? 'bg-blue-50 opacity-60' : 'hover:bg-slate-50'}`}>
                        <GripVertical className="h-4 w-4 flex-shrink-0 cursor-grab text-slate-300 active:cursor-grabbing" />
                        <span className={`min-w-0 flex-1 truncate ${visibleCols.has(col.key) ? 'text-slate-700' : 'text-slate-400'}`}>{col.label}</span>
                        <button onClick={() => moveColumn(col.key, -1)} disabled={index === 0} title="Monter"
                          className="rounded p-1 text-slate-400 hover:bg-white hover:text-blue-600 disabled:opacity-20"><ChevronUp className="h-3.5 w-3.5" /></button>
                        <button onClick={() => moveColumn(col.key, 1)} disabled={index === columnOrder.length - 1} title="Descendre"
                          className="rounded p-1 text-slate-400 hover:bg-white hover:text-blue-600 disabled:opacity-20"><ChevronDownIcon className="h-3.5 w-3.5" /></button>
                        <button onClick={() => toggleCol(col.key)} title={visibleCols.has(col.key) ? 'Masquer' : 'Afficher'}
                          className="rounded p-1 hover:bg-white">
                          {visibleCols.has(col.key) ? <Eye className="h-4 w-4 text-blue-600" /> : <EyeOff className="h-4 w-4 text-slate-300" />}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {activeTab === 'list' && (
        <>
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr>
                    {columnOrder.map(renderColumnHeader)}
                    <th className="px-4 py-2.5 text-right text-xs font-medium text-slate-500 whitespace-nowrap"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginated.map(c => (
                    <tr key={c.id} onClick={() => setSidePanelContact(c)} className="hover:bg-slate-50 transition-colors group cursor-pointer">
                      {columnOrder.map(key => renderContactCell(c, key))}
                      <td className="px-4 py-3 whitespace-nowrap" onClick={e => e.stopPropagation()}>
                        <div className="flex justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          {onOpenContact && (
                            <button onClick={() => onOpenContact(c.id)} className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg transition-colors" title="Ouvrir la fiche"><PanelRight className="w-3.5 h-3.5" /></button>
                          )}
                          <button
                            onClick={() => addToCallList(c.id)}
                            className={`p-1.5 rounded-lg transition-colors ${addedToCallList.has(c.id) ? 'text-emerald-600 bg-emerald-50' : 'text-amber-600 hover:bg-amber-50'}`}
                            title={addedToCallList.has(c.id) ? 'Ajoute !' : 'Ajouter aux appels'}
                          >
                            <PhoneCall className="w-3.5 h-3.5" />
                          </button>
                          {canModify && <button onClick={() => handleEdit(c)} className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"><Edit className="w-3.5 h-3.5" /></button>}
                          {canDelete && <button onClick={() => handleDelete(c.id)} className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg transition-colors"><Trash2 className="w-3.5 h-3.5" /></button>}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {filteredContacts.length === 0 && (
                <div className="text-center py-16 text-slate-400">
                  <Tag className="w-10 h-10 mx-auto mb-3 text-slate-200" />
                  <p className="font-medium">Aucun contact trouvé</p>
                </div>
              )}
            </div>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between">
              <span className="text-sm text-slate-500">
                {(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, filteredContacts.length)} sur {filteredContacts.length}
              </span>
              <div className="flex items-center gap-1">
                <button onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1} className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed">
                  <ChevronLeft className="w-4 h-4 text-slate-600" />
                </button>
                {Array.from({ length: Math.min(totalPages, 7) }, (_, i) => {
                  const page = totalPages <= 7 ? i + 1 : currentPage <= 4 ? i + 1 : currentPage >= totalPages - 3 ? totalPages - 6 + i : currentPage - 3 + i;
                  return (
                    <button key={page} onClick={() => setCurrentPage(page)}
                      className={`w-8 h-8 rounded-lg text-sm font-medium transition-colors ${page === currentPage ? 'bg-blue-600 text-white' : 'border border-slate-200 text-slate-700 hover:bg-slate-50'}`}
                    >{page}</button>
                  );
                })}
                <button onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages} className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed">
                  <ChevronRight className="w-4 h-4 text-slate-600" />
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {activeTab === 'map' && <ContactMap contacts={contacts} onContactsUpdated={loadContacts} />}

      {showCsvImport && (
        <CsvImport
          onClose={() => setShowCsvImport(false)}
          onImported={() => { void loadContacts(); }}
        />
      )}

      {sidePanelContact && (
        <ContactSidePanel
          contact={sidePanelContact}
          onClose={() => setSidePanelContact(null)}
          onOpenFull={() => { onOpenContact?.(sidePanelContact.id); setSidePanelContact(null); }}
          availableTags={availableTags}
          onUpdated={() => void loadContacts()}
          onEdit={c => { setSidePanelContact(null); handleEdit(c); }}
        />
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4">
          <div className="bg-white rounded-xl shadow-sm max-w-2xl w-full max-h-[92vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-slate-100 px-4 py-4 sm:px-6 flex justify-between items-center rounded-t-2xl">
              <h2 className="text-xl font-semibold text-slate-900">{editingContact ? 'Modifier le contact' : 'Nouveau contact'}</h2>
              <button onClick={() => { setShowModal(false); resetForm(); }} className="p-2 hover:bg-slate-100 rounded-xl transition-colors"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleSubmit} className="p-4 space-y-5 sm:p-6">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5 ">Entreprise *</label>
                <input required type="text" value={formData.entreprise} onChange={e => setFormData({ ...formData, entreprise: e.target.value })} placeholder="Nom de l’entreprise" className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none" />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5 ">Prénom du contact</label>
                  <input type="text" value={formData.prenom} onChange={e => setFormData({ ...formData, prenom: e.target.value })} placeholder="Optionnel" className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5 ">Nom du contact</label>
                  <input type="text" value={formData.nom} onChange={e => setFormData({ ...formData, nom: e.target.value })} placeholder="Optionnel" className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none" />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5 ">Pays *</label>
                  <select value={formData.pays} onChange={e => setFormData({ ...formData, pays: e.target.value as Contact['pays'] })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none bg-white">
                    {(brand.code === 'webfityou' ? ['France'] as const : PAYS).map(p => <option key={p} value={p}>{getPaysFlag(p)} {p}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5 ">Secteur</label>
                  <div className="space-y-1.5">
                    <select
                      value={secteurGroupe}
                      onChange={e => {
                        const groupe = e.target.value;
                        setSecteurGroupe(groupe);
                        const secteurs = SECTEUR_GROUPS.find(g => g.label === groupe)?.secteurs || [];
                        setFormData(prev => ({ ...prev, secteur_activite: secteurs.includes(prev.secteur_activite) ? prev.secteur_activite : '' }));
                      }}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none bg-white"
                    >
                      {SECTEUR_GROUPS.map(g => <option key={g.label} value={g.label}>{g.label}</option>)}
                    </select>
                    <select
                      value={formData.secteur_activite}
                      onChange={e => setFormData({ ...formData, secteur_activite: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none bg-white"
                    >
                      <option value="">— Choisir —</option>
                      {(SECTEUR_GROUPS.find(g => g.label === secteurGroupe)?.secteurs || []).map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5 ">Email</label>
                  <input type="email" value={formData.email} onChange={e => setFormData({ ...formData, email: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5 ">Téléphone</label>
                  <input type="tel" value={formData.telephone} onChange={e => setFormData({ ...formData, telephone: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5 ">Adresse</label>
                <div className="space-y-2">
                  <input type="text" placeholder="Rue, numéro..." value={formData.adresse} onChange={e => setFormData({ ...formData, adresse: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none" />
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input type="text" placeholder="Code postal" value={formData.code_postal} onChange={e => setFormData({ ...formData, code_postal: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none" />
                    <input type="text" placeholder="Ville" value={formData.ville} onChange={e => setFormData({ ...formData, ville: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none" />
                  </div>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-2 ">Réseaux sociaux</label>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {[
                    { key: 'instagram', icon: Instagram, color: 'text-pink-600', label: 'Instagram' },
                    { key: 'facebook', icon: Facebook, color: 'text-blue-600', label: 'Facebook' },
                    { key: 'linkedin', icon: Linkedin, color: 'text-blue-700', label: 'LinkedIn' },
                    { key: 'twitter', icon: Twitter, color: 'text-sky-500', label: 'Twitter' },
                  ].map(({ key, icon: Icon, color, label }) => (
                    <div key={key} className="flex items-center gap-2 border border-slate-200 rounded-xl px-3 py-2">
                      <Icon className={`w-4 h-4 ${color} flex-shrink-0`} />
                      <input
                        type="text"
                        value={(formData as any)[key]}
                        onChange={e => setFormData({ ...formData, [key]: e.target.value })}
                        placeholder={label}
                        className="flex-1 text-sm outline-none bg-transparent"
                      />
                    </div>
                  ))}
                </div>
              </div>
              {/* Entreprise details */}
              <div className="border border-slate-200 rounded-xl p-4 space-y-3 bg-slate-50/50">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <p className="text-xs font-semibold text-slate-500 ">Informations entreprise</p>
                  <SirenEnrichButton
                    sirenSiret={formData.siren_siret}
                    entreprise={formData.entreprise}
                    onApply={(r: SirenResult) => {
                      if (r.secteur_suggestion) setSecteurGroupe(findSecteurGroupe(r.secteur_suggestion));
                      setFormData(prev => ({
                        ...prev,
                        entreprise: r.entreprise || prev.entreprise,
                        siren_siret: r.siret || prev.siren_siret,
                        adresse: r.adresse || prev.adresse,
                        code_postal: r.code_postal || prev.code_postal,
                        ville: r.ville || prev.ville,
                        secteur_activite: r.secteur_suggestion || prev.secteur_activite,
                      }));
                    }}
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1.5 ">SIREN / SIRET</label>
                    <div className="flex items-center gap-2 border border-slate-200 rounded-xl px-3 py-2 bg-white">
                      <Hash className="w-4 h-4 text-slate-400 flex-shrink-0" />
                      <input
                        type="text"
                        value={formData.siren_siret}
                        onChange={e => setFormData({ ...formData, siren_siret: e.target.value })}
                        placeholder="123456789 ou 12345678900012"
                        className="flex-1 text-sm outline-none bg-transparent font-mono"
                        maxLength={14}
                      />
                    </div>
                    {formData.siren_siret && formData.siren_siret.length !== 9 && formData.siren_siret.length !== 14 && (
                      <p className="text-xs text-amber-600 mt-1">SIREN = 9 chiffres, SIRET = 14 chiffres</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1.5 ">Site web</label>
                    <div className="flex items-center gap-2 border border-slate-200 rounded-xl px-3 py-2 bg-white">
                      <Globe className="w-4 h-4 text-slate-400 flex-shrink-0" />
                      <input
                        type="text"
                        value={formData.site_web}
                        onChange={e => setFormData({ ...formData, site_web: e.target.value })}
                        placeholder="www.exemple.fr"
                        className="flex-1 text-sm outline-none bg-transparent"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5 ">Notes entreprise</label>
                  <textarea
                    value={formData.notes_entreprise}
                    onChange={e => setFormData({ ...formData, notes_entreprise: e.target.value })}
                    rows={3}
                    placeholder="Contexte, historique, besoins identifiés, concurrents, budget estimé..."
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none resize-none bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-2 ">
                    Score PageSpeed Insights
                    <span className="ml-2 text-slate-400 font-normal normal-case">0–49 lent • 50–89 moyen • 90+ rapide</span>
                  </label>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="flex items-center gap-2 border border-slate-200 rounded-xl px-3 py-2 bg-white">
                      <Smartphone className="w-4 h-4 text-slate-400 flex-shrink-0" />
                      <span className="text-xs text-slate-500 flex-shrink-0">Mobile</span>
                      <input
                        type="number"
                        min={0} max={100}
                        value={formData.pagespeed_mobile ?? ''}
                        onChange={e => setFormData({ ...formData, pagespeed_mobile: e.target.value ? Number(e.target.value) : null })}
                        placeholder="—"
                        className="flex-1 text-sm outline-none bg-transparent text-center font-semibold w-12"
                      />
                      {formData.pagespeed_mobile !== null && (
                        <PageSpeedBadge score={formData.pagespeed_mobile} />
                      )}
                    </div>
                    <div className="flex items-center gap-2 border border-slate-200 rounded-xl px-3 py-2 bg-white">
                      <Monitor className="w-4 h-4 text-slate-400 flex-shrink-0" />
                      <span className="text-xs text-slate-500 flex-shrink-0">Desktop</span>
                      <input
                        type="number"
                        min={0} max={100}
                        value={formData.pagespeed_desktop ?? ''}
                        onChange={e => setFormData({ ...formData, pagespeed_desktop: e.target.value ? Number(e.target.value) : null })}
                        placeholder="—"
                        className="flex-1 text-sm outline-none bg-transparent text-center font-semibold w-12"
                      />
                      {formData.pagespeed_desktop !== null && (
                        <PageSpeedBadge score={formData.pagespeed_desktop} />
                      )}
                    </div>
                  </div>
                  {formData.site_web && (
                    <a
                      href={`https://pagespeed.web.dev/analysis?url=${encodeURIComponent(formData.site_web.startsWith('http') ? formData.site_web : 'https://' + formData.site_web)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 mt-2 text-xs text-blue-600 hover:text-blue-800"
                    >
                      <RefreshCw className="w-3 h-3" />
                      Tester sur PageSpeed Insights
                    </a>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5 ">Statut</label>
                  <select value={formData.statut} onChange={e => setFormData({ ...formData, statut: e.target.value as Contact['statut'] })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none bg-white">
                    {STATUTS.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5 ">Intérêt</label>
                  <select value={formData.interet} onChange={e => setFormData({ ...formData, interet: e.target.value as Contact['interet'] })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none bg-white">
                    <option value="">À qualifier</option>
                    <option value="Intéressé">Intéressé</option>
                    <option value="Non intéressé">Non intéressé</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-2 ">Tags</label>
                <div className="flex flex-wrap gap-2">
                  {availableTags.map(tag => (
                    <button key={tag} type="button" onClick={() => toggleTag(tag)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${formData.tags.includes(tag) ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}
                    >{tag}</button>
                  ))}
                </div>
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => { setShowModal(false); resetForm(); }} className="flex-1 px-4 py-2.5 border border-slate-200 text-slate-700 rounded-xl hover:bg-slate-50 text-sm font-medium transition-colors">Annuler</button>
                <button type="submit" className="flex-1 px-4 py-2.5 bg-slate-900 text-white rounded-xl hover:bg-slate-800 text-sm font-medium transition-colors shadow-sm">{editingContact ? 'Mettre à jour' : 'Créer'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function PageSpeedBadge({ score }: { score: number }) {
  const color = score >= 90 ? 'bg-emerald-100 text-emerald-700' : score >= 50 ? 'bg-amber-100 text-amber-700' : 'bg-red-100 text-red-700';
  return <span className={`px-1.5 py-0.5 rounded text-xs font-semibold ${color}`}>{score}</span>;
}
