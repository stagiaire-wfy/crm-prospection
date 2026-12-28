// @ts-nocheck -- code importé de Crm-wfy, typage à nettoyer progressivement
import { EntityFilter } from '../components/EntityFilter';
import { ENTITIES, type Entity, type Scope } from '../lib/finance';
import PageHeader from '../../ui/PageHeader';
import InfoTip from '../../ui/InfoTip';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { storageService } from '../services/storage.service';
import { RappelsPanel } from '../components/RappelsPanel';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Ligature as FileSignature, Plus, X, Pencil, Trash2, ChevronUp, ChevronDown, ChevronsUpDown, Search, CheckCircle2, Clock, FileX, FileText, Upload, Download, Eye, Bell, CalendarClock } from 'lucide-react';
import { formatDate } from '../utils/format';

interface Rappel {
  id: string;
  delai_jours: number;
  reference_date: string;
  due_date: string;
  statut: 'en_attente' | 'fait' | 'ignore';
  note: string;
}

interface Contrat {
  legal_entity: Entity;
  id: string;
  numero: string;
  titre: string;
  type_contrat: string;
  statut: string;
  date_creation: string;
  date_signature: string | null;
  date_debut: string | null;
  date_fin: string | null;
  montant_ht: number;
  tva_pourcent: number;
  montant_ttc: number;
  file_url: string | null;
  notes: string;
  envoye_le: string | null;
  rappels_actifs: boolean;
  client_id: string;
  clients: { prenom: string; nom: string; entreprise: string | null };
  rappels?: Rappel[];
}

interface Client {
  id: string;
  prenom: string;
  nom: string;
  entreprise: string | null;
}

type SortKey = 'numero' | 'client' | 'date_creation' | 'montant_ttc' | 'statut';
type SortDir = 'asc' | 'desc';

const STATUTS: Record<string, { label: string; dot: string; cls: string }> = {
  brouillon:  { label: 'Brouillon',   dot: 'bg-gray-400',   cls: 'bg-gray-100 text-gray-600' },
  envoye:     { label: 'Envoyé',      dot: 'bg-blue-500',   cls: 'bg-blue-50 text-blue-700' },
  en_attente: { label: 'En attente',  dot: 'bg-amber-500',  cls: 'bg-amber-50 text-amber-700' },
  signe:      { label: 'Signé',       dot: 'bg-green-500',  cls: 'bg-green-50 text-green-700' },
  refuse:     { label: 'Refusé',      dot: 'bg-red-500',    cls: 'bg-red-50 text-red-700' },
  expire:     { label: 'Expiré',      dot: 'bg-gray-400',   cls: 'bg-gray-100 text-gray-500' },
  resilie:    { label: 'Résilié',     dot: 'bg-red-400',    cls: 'bg-red-50 text-red-600' },
};

const TYPES = ['prestation', 'maintenance', 'abonnement', 'partenariat', 'autre'];

const KPI_LIST = [
  { key: 'all',       label: 'Total',       icon: FileSignature, bg: 'bg-slate-50', ring: 'ring-slate-200', text: 'text-slate-700' },
  { key: 'envoye',    label: 'Envoyés',     icon: FileText,      bg: 'bg-blue-50',  ring: 'ring-blue-200',  text: 'text-blue-700' },
  { key: 'en_attente',label: 'En attente',  icon: Clock,         bg: 'bg-amber-50', ring: 'ring-amber-200', text: 'text-amber-700' },
  { key: 'signe',     label: 'Signés',      icon: CheckCircle2,  bg: 'bg-green-50', ring: 'ring-green-200', text: 'text-green-700' },
  { key: 'refuse',    label: 'Refusés',     icon: FileX,         bg: 'bg-red-50',   ring: 'ring-red-200',   text: 'text-red-700' },
];

const emptyForm = {
  legal_entity: 'digital-ia' as Entity,
  client_id: '', numero: '', titre: '',
  type_contrat: 'prestation', statut: 'brouillon',
  date_creation: new Date().toISOString().split('T')[0],
  date_signature: '', date_debut: '', date_fin: '',
  montant_ht: '', tva_pourcent: '20',
  envoye_le: '', notes: '',
};

function SortIcon({ col, sortKey, sortDir }: { col: SortKey; sortKey: SortKey; sortDir: SortDir }) {
  if (col !== sortKey) return <ChevronsUpDown className="h-3.5 w-3.5 text-gray-300 ml-1 inline" />;
  return sortDir === 'asc'
    ? <ChevronUp className="h-3.5 w-3.5 text-blue-500 ml-1 inline" />
    : <ChevronDown className="h-3.5 w-3.5 text-blue-500 ml-1 inline" />;
}

export const ContratsPage: React.FC = () => {
  const { user } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [allItems, setItems] = useState<Contrat[]>([]);
  const [scope,setScope] = useState<Scope>('all');
  const items = allItems.filter(x => scope === 'all' || x.legal_entity === scope);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState(emptyForm);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [search, setSearch] = useState('');
  const [filterStatut, setFilterStatut] = useState('all');
  const [sortKey, setSortKey] = useState<SortKey>('date_creation');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => { loadItems(); loadClients(); }, []);

  const loadItems = async () => {
    try {
      const { data, error } = await supabase
        .from('contrats')
        .select('*, clients(prenom, nom, entreprise)')
        .order('date_creation', { ascending: false });
      if (error) throw error;

      const ids = (data || []).map(c => c.id);
      let rappelsMap: Record<string, Rappel[]> = {};
      if (ids.length > 0) {
        const { data: rappelsData } = await supabase
          .from('rappels')
          .select('*')
          .eq('type_document', 'contrat')
          .in('document_id', ids)
          .order('due_date', { ascending: true });
        (rappelsData || []).forEach(r => {
          if (!rappelsMap[r.document_id]) rappelsMap[r.document_id] = [];
          rappelsMap[r.document_id].push(r);
        });
      }

      setItems((data || []).map(c => ({ ...c, rappels: rappelsMap[c.id] || [] })));
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  };

  const loadClients = async () => {
    const { data } = await supabase.from('clients').select('id, prenom, nom, entreprise').order('nom');
    setClients(data || []);
  };

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortKey(key); setSortDir('asc'); }
  };

  const kpis = useMemo(() => KPI_LIST.map(k => ({
    ...k,
    count: k.key === 'all' ? items.length : items.filter(c => c.statut === k.key).length,
    amount: (k.key === 'all' ? items : items.filter(c => c.statut === k.key))
      .reduce((s, c) => s + c.montant_ttc, 0),
    pendingRappels: (k.key === 'all' ? items : items.filter(c => c.statut === k.key))
      .reduce((s, c) => s + (c.rappels?.filter(r => r.statut === 'en_attente').length || 0), 0),
  })), [items]);

  const filtered = useMemo(() => {
    let list = items;
    if (filterStatut !== 'all') list = list.filter(c => c.statut === filterStatut);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(c =>
        c.numero.toLowerCase().includes(q) ||
        c.titre.toLowerCase().includes(q) ||
        `${c.clients.prenom} ${c.clients.nom}`.toLowerCase().includes(q) ||
        (c.clients.entreprise || '').toLowerCase().includes(q)
      );
    }
    return [...list].sort((a, b) => {
      let va: string | number, vb: string | number;
      switch (sortKey) {
        case 'numero': va = a.numero; vb = b.numero; break;
        case 'client': va = `${a.clients.nom} ${a.clients.prenom}`; vb = `${b.clients.nom} ${b.clients.prenom}`; break;
        case 'date_creation': va = a.date_creation; vb = b.date_creation; break;
        case 'montant_ttc': va = a.montant_ttc; vb = b.montant_ttc; break;
        case 'statut': va = a.statut; vb = b.statut; break;
        default: return 0;
      }
      if (va < vb) return sortDir === 'asc' ? -1 : 1;
      if (va > vb) return sortDir === 'asc' ? 1 : -1;
      return 0;
    });
  }, [items, filterStatut, search, sortKey, sortDir]);

  const totalPendingRappels = useMemo(() =>
    items.reduce((s, c) => s + (c.rappels?.filter(r => {
      if (r.statut !== 'en_attente') return false;
      return new Date(r.due_date) <= new Date();
    }).length || 0), 0)
  , [items]);

  const openCreate = () => {
    setEditingId(null); setFormData(emptyForm); setPendingFile(null); setShowForm(true);
  };

  const openEdit = (item: Contrat, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingId(item.id);
    setFormData({
      legal_entity: item.legal_entity,
      client_id: item.client_id,
      numero: item.numero,
      titre: item.titre,
      type_contrat: item.type_contrat,
      statut: item.statut,
      date_creation: item.date_creation,
      date_signature: item.date_signature || '',
      date_debut: item.date_debut || '',
      date_fin: item.date_fin || '',
      montant_ht: (item.montant_ht / 100).toString(),
      tva_pourcent: item.tva_pourcent.toString(),
      envoye_le: item.envoye_le ? item.envoye_le.slice(0, 16) : '',
      notes: item.notes,
    });
    setPendingFile(null);
    setShowForm(true);
  };

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm('Supprimer ce contrat ?')) return;
    await supabase.from('rappels').delete().eq('document_id', id).eq('type_document', 'contrat');
    await supabase.from('contrats').delete().eq('id', id);
    loadItems();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) return;
    setUploading(true);
    try {
      const ht = Math.round(parseFloat(formData.montant_ht || '0') * 100);
      const tva = parseFloat(formData.tva_pourcent || '0');
      let file_url: string | undefined = undefined;

      if (pendingFile) {
        file_url = await storageService.uploadFile(pendingFile, 'contracts', formData.client_id);
      }

      const payload: Record<string, unknown> = {
        legal_entity: formData.legal_entity,
        client_id: formData.client_id,
        numero: formData.numero,
        titre: formData.titre,
        type_contrat: formData.type_contrat,
        statut: formData.statut,
        date_creation: formData.date_creation,
        date_signature: formData.date_signature || null,
        date_debut: formData.date_debut || null,
        date_fin: formData.date_fin || null,
        montant_ht: ht,
        tva_pourcent: tva,
        montant_ttc: Math.round(ht * (1 + tva / 100)),
        notes: formData.notes,
        envoye_le: formData.envoye_le ? new Date(formData.envoye_le).toISOString() : null,
        rappels_actifs: !!formData.envoye_le,
        created_by: user.id,
      };
      if (file_url !== undefined) payload.file_url = file_url;

      if (editingId) {
        delete payload.created_by;
        const { error } = await supabase.from('contrats').update(payload).eq('id', editingId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('contrats').insert([payload]);
        if (error) throw error;
      }

      setShowForm(false); setEditingId(null); setFormData(emptyForm); setPendingFile(null);
      loadItems();
    } catch (err) { console.error(err); alert('Erreur lors de la sauvegarde'); }
    finally { setUploading(false); }
  };

  const cancel = () => { setShowForm(false); setEditingId(null); setFormData(emptyForm); setPendingFile(null); };

  const handleDownload = async (contrat: Contrat, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!contrat.file_url) return;
    try {
      const blob = await storageService.downloadFile(contrat.file_url);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `contrat-${contrat.numero}.pdf`;
      a.click(); URL.revokeObjectURL(url);
    } catch (err) { console.error(err); }
  };

  const ttcEstimate = formData.montant_ht
    ? parseFloat(formData.montant_ht) * (1 + parseFloat(formData.tva_pourcent || '0') / 100)
    : null;

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <div className="flex flex-col items-center gap-3">
        <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
        <span className="text-sm text-gray-500">Chargement...</span>
      </div>
    </div>
  );

  return (
    <div className="mx-auto max-w-6xl space-y-5">

      <EntityFilter value={scope} onChange={setScope} />
      <PageHeader
        title={<span className="inline-flex items-center gap-2">Contrats<InfoTip text="Engagement signé avec un client : durée, montant et fichier PDF. Les rappels vous préviennent quand un contrat tarde à être signé." /></span>}
        subtitle={<>{items.length} contrat{items.length > 1 ? 's' : ''} au total</>}
        actions={!showForm ? (
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4 mr-2" />
            Nouveau contrat
          </Button>
        ) : undefined}
      />

      {/* Alerte rappels dus */}
      {totalPendingRappels > 0 && (
        <div className="flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
          <Bell className="h-5 w-5 text-amber-500 shrink-0" />
          <div>
            <p className="text-sm font-semibold text-amber-800">
              {totalPendingRappels} relance{totalPendingRappels > 1 ? 's' : ''} à effectuer aujourd'hui
            </p>
            <p className="text-xs text-amber-600 mt-0.5">
              Cliquez sur un contrat pour voir les détails et marquer les rappels comme traités.
            </p>
          </div>
        </div>
      )}

      {/* KPI cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {kpis.map(k => {
          const Icon = k.icon;
          const active = filterStatut === k.key;
          return (
            <button
              key={k.key}
              onClick={() => setFilterStatut(k.key)}
              className={`text-left p-4 rounded-xl border transition-colors ${
                active ? 'border-slate-900 bg-white' : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className={`text-xs font-semibold  ${active ? k.text : 'text-gray-500'}`}>
                  {k.label}
                </span>
                <div className="relative">
                  <Icon className={`h-4 w-4 ${active ? k.text : 'text-gray-300'}`} />
                  {k.pendingRappels > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 w-3.5 h-3.5 bg-amber-500 rounded-full text-[9px] text-white font-semibold flex items-center justify-center leading-none">
                      {k.pendingRappels}
                    </span>
                  )}
                </div>
              </div>
              <div className={`text-2xl font-semibold ${active ? k.text : 'text-gray-800'}`}>{k.count}</div>
              <div className={`text-xs mt-1 font-medium ${active ? k.text : 'text-gray-400'}`}>
                {(k.amount / 100).toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: 0 })} € TTC
              </div>
            </button>
          );
        })}
      </div>

      {/* Formulaire */}
      {showForm && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-gray-50">
            <h2 className="font-semibold text-gray-800">{editingId ? 'Modifier le contrat' : 'Nouveau contrat'}</h2>
            <button onClick={cancel} className="text-gray-400 hover:text-gray-600 transition-colors">
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="p-6">
            <form onSubmit={handleSubmit} className="space-y-5">
              <EntityFilter all={false} value={formData.legal_entity} onChange={legal_entity => setFormData({...formData,legal_entity})} />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 mb-1.5">Client *</label>
                  <select
                    value={formData.client_id}
                    onChange={e => setFormData({ ...formData, client_id: e.target.value })}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                    required
                  >
                    <option value="">Sélectionner un client</option>
                    {clients.map(c => (
                      <option key={c.id} value={c.id}>
                        {c.prenom} {c.nom}{c.entreprise ? ` — ${c.entreprise}` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <Input label="Numéro *" value={formData.numero}
                  onChange={e => setFormData({ ...formData, numero: e.target.value })}
                  placeholder="CTR-2026-001" required />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Input label="Titre du contrat *" value={formData.titre}
                  onChange={e => setFormData({ ...formData, titre: e.target.value })}
                  placeholder="Ex: Prestation SEO annuelle" required />
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[13px] font-medium text-slate-700 mb-1.5">Type</label>
                    <select value={formData.type_contrat}
                      onChange={e => setFormData({ ...formData, type_contrat: e.target.value })}
                      className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white capitalize"
                    >
                      {TYPES.map(t => <option key={t} value={t} className="capitalize">{t}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[13px] font-medium text-slate-700 mb-1.5">Statut</label>
                    <select value={formData.statut}
                      onChange={e => setFormData({ ...formData, statut: e.target.value })}
                      className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                    >
                      {Object.entries(STATUTS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                    </select>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <Input label="Date création *" type="date" value={formData.date_creation}
                  onChange={e => setFormData({ ...formData, date_creation: e.target.value })} required />
                <Input label="Date signature" type="date" value={formData.date_signature}
                  onChange={e => setFormData({ ...formData, date_signature: e.target.value })} />
                <Input label="Date début" type="date" value={formData.date_debut}
                  onChange={e => setFormData({ ...formData, date_debut: e.target.value })} />
                <Input label="Date fin" type="date" value={formData.date_fin}
                  onChange={e => setFormData({ ...formData, date_fin: e.target.value })} />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Input label="Montant HT (€) *" type="number" step="0.01" value={formData.montant_ht}
                  onChange={e => setFormData({ ...formData, montant_ht: e.target.value })} required />
                <Input label="TVA (%)" type="number" step="0.01" value={formData.tva_pourcent}
                  onChange={e => setFormData({ ...formData, tva_pourcent: e.target.value })} />
                <div className="flex items-end">
                  {ttcEstimate !== null && (
                    <div className="w-full bg-slate-50 rounded-xl px-4 py-3 border border-blue-100">
                      <p className="text-xs text-gray-500">TTC estimé</p>
                      <p className="text-lg font-semibold text-blue-700">{ttcEstimate.toFixed(2)} €</p>
                    </div>
                  )}
                </div>
              </div>

              {/* Horodatage */}
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
                <div className="flex items-center gap-2 mb-3">
                  <CalendarClock className="h-4 w-4 text-amber-600" />
                  <span className="text-sm font-semibold text-amber-800">Horodatage & rappels</span>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1.5">
                    Date d'envoi au client (référence pour les rappels)
                  </label>
                  <input
                    type="datetime-local"
                    value={formData.envoye_le}
                    onChange={e => setFormData({ ...formData, envoye_le: e.target.value })}
                    className="w-full sm:w-72 px-3 py-2.5 text-sm border border-amber-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400 bg-white"
                  />
                  <p className="text-xs text-amber-600 mt-1.5">
                    Une fois enregistré, vous pourrez configurer des rappels J+2, J+5, J+7...
                  </p>
                </div>
              </div>

              {/* Upload fichier */}
              <div>
                <label className="block text-[13px] font-medium text-slate-700 mb-1.5">
                  Fichier contrat (PDF, DOCX...)
                </label>
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="border-2 border-dashed border-gray-200 rounded-xl p-5 text-center cursor-pointer hover:border-blue-300 hover:bg-blue-50/30 transition-colors"
                >
                  <Upload className="h-6 w-6 text-gray-300 mx-auto mb-2" />
                  {pendingFile ? (
                    <p className="text-sm text-blue-700 font-medium">{pendingFile.name}</p>
                  ) : (
                    <p className="text-sm text-gray-400">Cliquez pour choisir un fichier</p>
                  )}
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.doc,.docx,.odt"
                  className="hidden"
                  onChange={e => setPendingFile(e.target.files?.[0] || null)}
                />
              </div>

              <div>
                <label className="block text-[13px] font-medium text-slate-700 mb-1.5">Notes</label>
                <textarea
                  value={formData.notes}
                  onChange={e => setFormData({ ...formData, notes: e.target.value })}
                  rows={3}
                  className="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Observations, conditions particulières..."
                />
              </div>

              <div className="flex justify-end gap-3 pt-1">
                <Button type="button" variant="secondary" onClick={cancel}>Annuler</Button>
                <Button type="submit" disabled={uploading}>
                  {uploading ? 'Enregistrement...' : editingId ? 'Mettre à jour' : 'Créer le contrat'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Barre de recherche */}
      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Rechercher un contrat ou client..."
            className="w-full pl-9 pr-3 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
          />
          {search && (
            <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        {filtered.length !== items.length && (
          <span className="text-sm text-gray-500">{filtered.length} résultat{filtered.length > 1 ? 's' : ''}</span>
        )}
      </div>

      {/* Tableau */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="py-20 text-center">
            <FileSignature className="h-10 w-10 text-gray-200 mx-auto mb-3" />
            <p className="text-gray-400 font-medium">Aucun contrat trouvé</p>
            <p className="text-gray-300 text-sm mt-1">Modifiez vos filtres ou créez un nouveau contrat</p>
          </div>
        ) : (
          <table className="w-full">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50/60">
                {([
                  ['numero',       'Numéro / Titre'],
                  ['client',       'Client'],
                  ['date_creation','Date'],
                  ['montant_ttc',  'Montant TTC'],
                  ['statut',       'Statut'],
                ] as [SortKey, string][]).map(([key, label]) => (
                  <th key={key} onClick={() => handleSort(key)}
                    className="px-5 py-3.5 text-left text-xs font-semibold text-gray-500 cursor-pointer select-none hover:text-gray-700 transition-colors">
                    {label}<SortIcon col={key} sortKey={sortKey} sortDir={sortDir} />
                  </th>
                ))}
                <th className="px-5 py-3.5 text-xs font-semibold text-gray-500 text-center">Fichier</th>
                <th className="px-5 py-3.5 w-24" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((item, idx) => {
                const st = STATUTS[item.statut] || STATUTS.brouillon;
                const pendingRappels = item.rappels?.filter(r => r.statut === 'en_attente') || [];
                const overdueRappels = pendingRappels.filter(r => new Date(r.due_date) <= new Date());
                const isExpanded = expandedId === item.id;

                return (
                  <React.Fragment key={item.id}>
                    <tr
                      onClick={() => setExpandedId(isExpanded ? null : item.id)}
                      className={`cursor-pointer transition-colors hover:bg-blue-50/30 border-b border-gray-50 group ${idx % 2 === 0 ? '' : 'bg-gray-50/30'} ${isExpanded ? 'bg-blue-50/20' : ''}`}
                    >
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">
                            <FileSignature className="h-4 w-4 text-slate-500" />
                          </div>
                          <div>
                            <div className="font-semibold text-gray-800 text-sm">{item.numero} <span className="text-xs text-slate-400">{ENTITIES[item.legal_entity]}</span></div>
                            <div className="text-xs text-gray-400 mt-0.5 max-w-[180px] truncate">{item.titre}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <div className="font-medium text-gray-800 text-sm">{item.clients.prenom} {item.clients.nom}</div>
                        {item.clients.entreprise && <div className="text-xs text-gray-400 mt-0.5">{item.clients.entreprise}</div>}
                      </td>
                      <td className="px-5 py-4">
                        <div className="text-sm text-gray-600">{formatDate(item.date_creation)}</div>
                        {item.envoye_le && (
                          <div className="text-xs text-gray-400 mt-0.5 flex items-center gap-1">
                            <CalendarClock className="h-3 w-3" />
                            Envoyé {formatDate(item.envoye_le)}
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-4">
                        <span className="font-semibold text-gray-900 text-sm">
                          {(item.montant_ttc / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2 })} €
                        </span>
                        <div className="text-xs text-gray-400 mt-0.5">
                          HT {(item.montant_ht / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2 })} €
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2">
                          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${st.cls}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
                            {st.label}
                          </span>
                          {overdueRappels.length > 0 && (
                            <span className="flex items-center gap-1 bg-amber-100 text-amber-700 text-xs font-semibold px-2 py-0.5 rounded-full">
                              <Bell className="h-3 w-3" />
                              {overdueRappels.length}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-4 text-center">
                        {item.file_url ? (
                          <div className="flex items-center justify-center gap-1">
                            <a href={item.file_url} target="_blank" rel="noopener noreferrer"
                              onClick={e => e.stopPropagation()}
                              className="p-1.5 text-blue-500 hover:bg-blue-50 rounded-lg transition-colors" title="Voir">
                              <Eye className="h-3.5 w-3.5" />
                            </a>
                            <button onClick={e => handleDownload(item, e)}
                              className="p-1.5 text-gray-500 hover:bg-gray-100 rounded-lg transition-colors" title="Télécharger">
                              <Download className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-gray-300 text-xs">—</span>
                        )}
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity" onClick={e => e.stopPropagation()}>
                          <button onClick={e => openEdit(item, e)}
                            className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors">
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button onClick={e => handleDelete(item.id, e)}
                            className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors">
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>

                    {/* Panneau rappels expandable */}
                    {isExpanded && (
                      <tr>
                        <td colSpan={7} className="px-8 py-5 bg-slate-50 border-b border-amber-100">
                          <div className="max-w-xl">
                            <RappelsPanel
                              documentId={item.id}
                              typeDocument="contrat"
                              clientId={item.client_id}
                              referenceDate={item.envoye_le}
                              rappels={item.rappels || []}
                              onUpdate={loadItems}
                            />
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
