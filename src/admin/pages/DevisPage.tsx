// @ts-nocheck -- code importé de Crm-wfy, typage à nettoyer progressivement
import { EntityFilter } from '../components/EntityFilter';
import { ENTITIES, type Entity, type Scope } from '../lib/finance';
import PageHeader from '../../ui/PageHeader';
import InfoTip from '../../ui/InfoTip';
import { convertDevisToFacture } from '../services/documents.service';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { storageService } from '../services/storage.service';
import { RappelsPanel } from '../components/RappelsPanel';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import {
  FileText, Plus, X, Pencil, Trash2,
  ChevronUp, ChevronDown, ChevronsUpDown,
  Search, TrendingUp, Clock, CheckCircle2, XCircle, Send,
  Upload, Download, Eye, Bell, CalendarClock, Receipt,
} from 'lucide-react';
import { paiementDevis, type FactureLiee } from '../lib/devis';
import { formatDate } from '../utils/format';

interface Rappel {
  id: string;
  delai_jours: number;
  reference_date: string;
  due_date: string;
  statut: 'en_attente' | 'fait' | 'ignore';
  note: string;
}

interface Devis {
  legal_entity: Entity;
  id: string;
  numero: string;
  date_emission: string;
  date_validite: string | null;
  statut: string;
  total_ttc: number;
  total_ht: number;
  tva_pourcent: number;
  client_id: string;
  file_url: string | null;
  envoye_le: string | null;
  rappels_actifs: boolean;
  clients: { prenom: string; nom: string; entreprise: string | null };
  rappels?: Rappel[];
  factures?: FactureLiee[];
}

interface Client {
  id: string;
  prenom: string;
  nom: string;
  entreprise: string | null;
}

type SortKey = 'numero' | 'client' | 'date_emission' | 'date_validite' | 'total_ttc' | 'statut';
type SortDir = 'asc' | 'desc';

const STATUTS: Record<string, { label: string; dot: string; cls: string }> = {
  brouillon: { label: 'Brouillon', dot: 'bg-gray-400',  cls: 'bg-gray-100 text-gray-600' },
  envoye:    { label: 'Envoyé',    dot: 'bg-blue-500',  cls: 'bg-blue-50 text-blue-700' },
  accepte:   { label: 'Accepté',   dot: 'bg-green-500', cls: 'bg-green-50 text-green-700' },
  refuse:    { label: 'Refusé',    dot: 'bg-red-500',   cls: 'bg-red-50 text-red-700' },
  expire:    { label: 'Expiré',    dot: 'bg-gray-400',  cls: 'bg-gray-100 text-gray-500' },
};

const KPI_STATUTS = [
  { key: 'all',     label: 'Total',    icon: FileText,     bg: 'bg-slate-50',  ring: 'ring-slate-200',  text: 'text-slate-700' },
  { key: 'envoye',  label: 'Envoyés',  icon: Send,         bg: 'bg-blue-50',   ring: 'ring-blue-200',   text: 'text-blue-700' },
  { key: 'accepte', label: 'Acceptés', icon: CheckCircle2, bg: 'bg-green-50',  ring: 'ring-green-200',  text: 'text-green-700' },
  { key: 'refuse',  label: 'Refusés',  icon: XCircle,      bg: 'bg-red-50',    ring: 'ring-red-200',    text: 'text-red-700' },
  { key: 'expire',  label: 'Expirés',  icon: Clock,        bg: 'bg-amber-50',  ring: 'ring-amber-200',  text: 'text-amber-700' },
];

const emptyForm = {
  legal_entity: 'digital-ia' as Entity,
  client_id: '', numero: '',
  date_emission: new Date().toISOString().split('T')[0],
  date_validite: '', total_ht: '', tva_pourcent: '20',
  statut: 'brouillon', envoye_le: '',
};

function SortIcon({ col, sortKey, sortDir }: { col: SortKey; sortKey: SortKey; sortDir: SortDir }) {
  if (col !== sortKey) return <ChevronsUpDown className="h-3.5 w-3.5 text-gray-300 ml-1 inline" />;
  return sortDir === 'asc'
    ? <ChevronUp className="h-3.5 w-3.5 text-blue-500 ml-1 inline" />
    : <ChevronDown className="h-3.5 w-3.5 text-blue-500 ml-1 inline" />;
}

export const DevisPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [allItems, setItems] = useState<Devis[]>([]);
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
  const [filterStatut, setFilterStatut] = useState<string>('all');
  const [sortKey, setSortKey] = useState<SortKey>('date_emission');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => { loadItems(); loadClients(); }, []);

  const loadItems = async () => {
    try {
      const { data, error } = await supabase
        .from('devis')
        .select('*, clients(prenom, nom, entreprise), factures!related_devis_id(numero, statut, total_ttc)')
        .order('date_emission', { ascending: false });
      if (error) throw error;

      const ids = (data || []).map(d => d.id);
      let rappelsMap: Record<string, Rappel[]> = {};
      if (ids.length > 0) {
        const { data: rappelsData } = await supabase
          .from('rappels')
          .select('*')
          .eq('type_document', 'devis')
          .in('document_id', ids)
          .order('due_date', { ascending: true });
        (rappelsData || []).forEach(r => {
          if (!rappelsMap[r.document_id]) rappelsMap[r.document_id] = [];
          rappelsMap[r.document_id].push(r);
        });
      }
      setItems((data || []).map(d => ({ ...d, rappels: rappelsMap[d.id] || [] })));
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

  const kpis = useMemo(() => {
    const totalTtc = items.reduce((s, d) => s + d.total_ttc, 0);
    return KPI_STATUTS.map(k => ({
      ...k,
      count: k.key === 'all' ? items.length : items.filter(d => d.statut === k.key).length,
      amount: k.key === 'all' ? totalTtc : items.filter(d => d.statut === k.key).reduce((s, d) => s + d.total_ttc, 0),
      pendingRappels: (k.key === 'all' ? items : items.filter(d => d.statut === k.key))
        .reduce((s, d) => s + (d.rappels?.filter(r => r.statut === 'en_attente').length || 0), 0),
    }));
  }, [items]);

  const filtered = useMemo(() => {
    let list = items;
    if (filterStatut !== 'all') list = list.filter(d => d.statut === filterStatut);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(d =>
        d.numero.toLowerCase().includes(q) ||
        `${d.clients.prenom} ${d.clients.nom}`.toLowerCase().includes(q) ||
        (d.clients.entreprise || '').toLowerCase().includes(q)
      );
    }
    return [...list].sort((a, b) => {
      let va: string | number, vb: string | number;
      switch (sortKey) {
        case 'numero': va = a.numero; vb = b.numero; break;
        case 'client': va = `${a.clients.nom} ${a.clients.prenom}`; vb = `${b.clients.nom} ${b.clients.prenom}`; break;
        case 'date_emission': va = a.date_emission; vb = b.date_emission; break;
        case 'date_validite': va = a.date_validite || ''; vb = b.date_validite || ''; break;
        case 'total_ttc': va = a.total_ttc; vb = b.total_ttc; break;
        case 'statut': va = a.statut; vb = b.statut; break;
        default: return 0;
      }
      if (va < vb) return sortDir === 'asc' ? -1 : 1;
      if (va > vb) return sortDir === 'asc' ? 1 : -1;
      return 0;
    });
  }, [items, filterStatut, search, sortKey, sortDir]);

  const totalPendingRappels = useMemo(() =>
    items.reduce((s, d) => s + (d.rappels?.filter(r => {
      return r.statut === 'en_attente' && new Date(r.due_date) <= new Date();
    }).length || 0), 0)
  , [items]);

  const openCreate = () => { setEditingId(null); setFormData(emptyForm); setPendingFile(null); setShowForm(true); };

  const openEdit = (item: Devis, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingId(item.id);
    setFormData({
      legal_entity: item.legal_entity,
      client_id: item.client_id,
      numero: item.numero,
      date_emission: item.date_emission,
      date_validite: item.date_validite || '',
      total_ht: (item.total_ht / 100).toString(),
      tva_pourcent: item.tva_pourcent.toString(),
      statut: item.statut,
      envoye_le: item.envoye_le ? item.envoye_le.slice(0, 16) : '',
    });
    setPendingFile(null);
    setShowForm(true);
  };

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm('Supprimer ce devis ?')) return;
    await supabase.from('rappels').delete().eq('document_id', id).eq('type_document', 'devis');
    const { error } = await supabase.from('devis').delete().eq('id', id);
    if (!error) loadItems();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) return;
    setUploading(true);
    try {
      const totalHt = Math.round(parseFloat(formData.total_ht) * 100);
      const tva = parseFloat(formData.tva_pourcent);
      let file_url: string | undefined = undefined;

      if (pendingFile) {
        file_url = await storageService.uploadFile(pendingFile, 'devis', formData.client_id);
      }

      const payload: Record<string, unknown> = {
        legal_entity: formData.legal_entity,
        client_id: formData.client_id,
        numero: formData.numero,
        date_emission: formData.date_emission,
        date_validite: formData.date_validite || null,
        total_ht: totalHt,
        tva_pourcent: tva,
        total_ttc: Math.round(totalHt * (1 + tva / 100)),
        statut: formData.statut,
        envoye_le: formData.envoye_le ? new Date(formData.envoye_le).toISOString() : null,
        rappels_actifs: !!formData.envoye_le,
        created_by_user_id: user.id,
      };
      if (file_url !== undefined) payload.file_url = file_url;

      if (editingId) {
        delete payload.created_by_user_id;
        const { error } = await supabase.from('devis').update(payload).eq('id', editingId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('devis').insert([payload]);
        if (error) throw error;
      }
      setShowForm(false); setEditingId(null); setFormData(emptyForm); setPendingFile(null);
      loadItems();
    } catch (err) { console.error(err); alert('Erreur lors de la sauvegarde'); }
    finally { setUploading(false); }
  };

  const cancel = () => { setShowForm(false); setEditingId(null); setFormData(emptyForm); setPendingFile(null); };

  const handleConvert = async (item: Devis, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const r = await convertDevisToFacture(item.id);
      alert(r.existing ? `Une facture existe déjà pour ce devis : ${r.numero}.` : `Facture ${r.numero} créée en brouillon. Retrouvez-la dans Factures.`);
    } catch (err) { alert(`Création impossible : ${err.message}`); }
  };

  const handleDownload = async (item: Devis, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!item.file_url) return;
    try {
      const blob = await storageService.downloadFile(item.file_url);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `devis-${item.legal_entity}-${item.numero}.pdf`;
      a.click(); URL.revokeObjectURL(url);
    } catch (err) { console.error(err); }
  };

  const ttcEstimate = formData.total_ht
    ? parseFloat(formData.total_ht) * (1 + parseFloat(formData.tva_pourcent || '0') / 100)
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
        title={<span className="inline-flex items-center gap-2">Devis<InfoTip text="Proposition chiffrée envoyée à un client. Une fois acceptée, elle débouche sur un contrat puis une facture. Les rappels vous aident à relancer les devis restés sans réponse." /></span>}
        subtitle={<>{items.length} devis au total</>}
        actions={!showForm ? (
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4 mr-2" />
            Nouveau devis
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
              Cliquez sur un devis pour voir les rappels et les marquer comme traités.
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
            <h2 className="font-semibold text-gray-800">{editingId ? 'Modifier le devis' : 'Nouveau devis'}</h2>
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
                <Input label="Numéro de devis *" value={formData.numero}
                  onChange={e => setFormData({ ...formData, numero: e.target.value })}
                  placeholder="DEV-2026-001" required />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Input label="Date d'émission *" type="date" value={formData.date_emission}
                  onChange={e => setFormData({ ...formData, date_emission: e.target.value })} required />
                <Input label="Date de validité" type="date" value={formData.date_validite}
                  onChange={e => setFormData({ ...formData, date_validite: e.target.value })} />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Input label="Montant HT (€) *" type="number" step="0.01" value={formData.total_ht}
                  onChange={e => setFormData({ ...formData, total_ht: e.target.value })} required />
                <Input label="TVA (%)" type="number" step="0.01" value={formData.tva_pourcent}
                  onChange={e => setFormData({ ...formData, tva_pourcent: e.target.value })} />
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

              {ttcEstimate !== null && (
                <div className="flex items-center gap-3 bg-slate-50 rounded-xl px-5 py-4 border border-blue-100">
                  <TrendingUp className="h-5 w-5 text-blue-500 shrink-0" />
                  <div>
                    <p className="text-xs text-gray-500 font-medium">Montant TTC estimé</p>
                    <p className="text-xl font-semibold text-blue-700">{ttcEstimate.toFixed(2)} €</p>
                  </div>
                </div>
              )}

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

              {/* Upload */}
              <div>
                <label className="block text-[13px] font-medium text-slate-700 mb-1.5">Fichier devis (PDF...)</label>
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="border-2 border-dashed border-gray-200 rounded-xl p-5 text-center cursor-pointer hover:border-blue-300 hover:bg-blue-50/30 transition-colors"
                >
                  <Upload className="h-6 w-6 text-gray-300 mx-auto mb-2" />
                  {pendingFile
                    ? <p className="text-sm text-blue-700 font-medium">{pendingFile.name}</p>
                    : <p className="text-sm text-gray-400">Cliquez pour choisir un fichier</p>}
                </div>
                <input ref={fileInputRef} type="file" accept=".pdf,.doc,.docx,.odt" className="hidden"
                  onChange={e => setPendingFile(e.target.files?.[0] || null)} />
              </div>

              <div className="flex justify-end gap-3 pt-1">
                <Button type="button" variant="secondary" onClick={cancel}>Annuler</Button>
                <Button type="submit" disabled={uploading}>
                  {uploading ? 'Enregistrement...' : editingId ? 'Mettre à jour' : 'Créer le devis'}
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
          <input type="text" value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Rechercher un devis ou client..."
            className="w-full pl-9 pr-3 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white" />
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
            <FileText className="h-10 w-10 text-gray-200 mx-auto mb-3" />
            <p className="text-gray-400 font-medium">Aucun devis trouvé</p>
            <p className="text-gray-300 text-sm mt-1">Modifiez vos filtres ou créez un nouveau devis</p>
          </div>
        ) : (
          <table className="w-full">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50/60">
                {([
                  ['numero',        'Numéro'],
                  ['client',        'Client'],
                  ['date_emission', 'Date émission'],
                  ['date_validite', 'Validité'],
                  ['total_ttc',     'Montant TTC'],
                  ['statut',        'Statut'],
                ] as [SortKey, string][]).map(([key, label]) => (
                  <th key={key} onClick={() => handleSort(key)}
                    className="px-5 py-3.5 text-left text-xs font-semibold text-gray-500 cursor-pointer select-none hover:text-gray-700 transition-colors">
                    {label}<SortIcon col={key} sortKey={sortKey} sortDir={sortDir} />
                  </th>
                ))}
                <th className="px-5 py-3.5 text-xs font-semibold text-gray-500 text-center">Fichier</th>
                <th className="px-5 py-3.5 w-20" />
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
                            <FileText className="h-4 w-4 text-slate-500" />
                          </div>
                          <span className="font-semibold text-gray-800 text-sm">{item.numero} <span className="text-xs text-slate-400">{ENTITIES[item.legal_entity]}</span></span>
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <div className="font-medium text-gray-800 text-sm">{item.clients.prenom} {item.clients.nom}</div>
                        {item.clients.entreprise && <div className="text-xs text-gray-400 mt-0.5">{item.clients.entreprise}</div>}
                      </td>
                      <td className="px-5 py-4">
                        <div className="text-sm text-gray-600">{formatDate(item.date_emission)}</div>
                        {item.envoye_le && (
                          <div className="text-xs text-gray-400 mt-0.5 flex items-center gap-1">
                            <CalendarClock className="h-3 w-3" />
                            {formatDate(item.envoye_le)}
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-4 text-sm text-gray-600">
                        {item.date_validite ? formatDate(item.date_validite) : <span className="text-gray-300">—</span>}
                      </td>
                      <td className="px-5 py-4">
                        <span className="font-semibold text-gray-900 text-sm">
                          {(item.total_ttc / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2 })} €
                        </span>
                        <div className="text-xs text-gray-400 mt-0.5">
                          HT {(item.total_ht / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2 })} €
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2">
                          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${st.cls}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
                            {st.label}
                          </span>
                          {paiementDevis(item.total_ttc, item.factures) && <span className="whitespace-nowrap rounded-full bg-slate-900 px-2 py-0.5 text-xs font-semibold text-white">{paiementDevis(item.total_ttc, item.factures)}</span>}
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
                            {item.statut === 'accepte' && !paiementDevis(item.total_ttc, item.factures) && (
                              <button onClick={e => handleConvert(item, e)} className="p-1.5 text-gray-500 hover:bg-gray-100 rounded-lg transition-colors" title="Créer la facture">
                                <Receipt className="h-3.5 w-3.5" />
                              </button>
                            )}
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
                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity"
                          onClick={e => e.stopPropagation()}>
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
                        <td colSpan={8} className="px-8 py-5 bg-slate-50 border-b border-amber-100">
                          <div className="max-w-xl">
                            <RappelsPanel
                              documentId={item.id}
                              typeDocument="devis"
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
