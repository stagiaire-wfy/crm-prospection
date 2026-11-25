// @ts-nocheck -- code importé de Crm-wfy, typage à nettoyer progressivement
import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { Card, CardContent } from './ui/Card';
import { Button } from './ui/Button';
import { Plus, X, Eye, EyeOff, Copy, Check, CreditCard as Edit2, Trash2, Key, ChevronDown, ChevronUp } from 'lucide-react';

interface Credential {
  id: string;
  client_id: string;
  nom: string;
  type: string;
  valeur: string;
  notes: string | null;
  created_at: string;
}

interface Props {
  clientId: string;
}

const TYPES: Record<string, { label: string; category: string }> = {
  supabase_url:           { label: 'Supabase URL',           category: 'Supabase' },
  supabase_anon_key:      { label: 'Supabase Anon Key',      category: 'Supabase' },
  supabase_service_role:  { label: 'Supabase Service Role',  category: 'Supabase' },
  github_token:           { label: 'GitHub Token',           category: 'GitHub' },
  netlify_token:          { label: 'Netlify Token',          category: 'Netlify' },
  gsc_client_id:          { label: 'Google Client ID',       category: 'Google' },
  gsc_client_secret:      { label: 'Google Client Secret',   category: 'Google' },
  gsc_redirect_uri:       { label: 'Google Redirect URI',    category: 'Google' },
  autre:                  { label: 'Autre',                  category: 'Autre' },
};

const TYPE_OPTIONS = [
  { value: 'supabase_url',          label: 'Supabase URL' },
  { value: 'supabase_anon_key',     label: 'Supabase Anon Key' },
  { value: 'supabase_service_role', label: 'Supabase Service Role' },
  { value: 'github_token',          label: 'GitHub Token' },
  { value: 'netlify_token',         label: 'Netlify Token' },
  { value: 'gsc_client_id',         label: 'Google Client ID' },
  { value: 'gsc_client_secret',     label: 'Google Client Secret' },
  { value: 'gsc_redirect_uri',      label: 'Google Redirect URI' },
  { value: 'autre',                 label: 'Autre' },
];

const emptyForm = { nom: '', type: 'autre', valeur: '', notes: '' };

const getCategory = (type: string) => TYPES[type]?.category || 'Autre';
const getTypeLabel = (type: string) => TYPES[type]?.label || type;

const CATEGORY_COLORS: Record<string, string> = {
  Supabase: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  GitHub:   'bg-gray-100 text-gray-700 border-gray-300',
  Netlify:  'bg-teal-50 text-teal-700 border-teal-200',
  Google:   'bg-blue-50 text-blue-700 border-blue-200',
  Autre:    'bg-amber-50 text-amber-700 border-amber-200',
};

export const CredentialsTab: React.FC<Props> = ({ clientId }) => {
  const [items, setItems] = useState<Credential[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [visible, setVisible] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => { load(); }, [clientId]);

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('client_credentials')
      .select('*')
      .eq('client_id', clientId)
      .order('type')
      .order('nom');
    if (!error) setItems(data || []);
    setLoading(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nom.trim() || !form.valeur.trim()) return;
    setSaving(true);
    const payload = {
      client_id: clientId,
      nom: form.nom.trim(),
      type: form.type,
      valeur: form.valeur.trim(),
      notes: form.notes || null,
      updated_at: new Date().toISOString(),
    };
    if (editingId) {
      await supabase.from('client_credentials').update(payload).eq('id', editingId);
    } else {
      await supabase.from('client_credentials').insert(payload);
    }
    await load();
    setForm(emptyForm);
    setShowForm(false);
    setEditingId(null);
    setSaving(false);
  };

  const handleEdit = (c: Credential) => {
    setForm({ nom: c.nom, type: c.type, valeur: c.valeur, notes: c.notes || '' });
    setEditingId(c.id);
    setShowForm(true);
    setExpanded(null);
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Supprimer cet accès ?')) return;
    await supabase.from('client_credentials').delete().eq('id', id);
    await load();
  };

  const copyVal = async (val: string, id: string) => {
    await navigator.clipboard.writeText(val);
    setCopied(id);
    setTimeout(() => setCopied(null), 2000);
  };

  const cancel = () => { setShowForm(false); setEditingId(null); setForm(emptyForm); };

  const grouped = items.reduce<Record<string, Credential[]>>((acc, c) => {
    const cat = getCategory(c.type);
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(c);
    return acc;
  }, {});

  if (loading) return <div className="text-gray-500 py-12 text-center">Chargement...</div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold text-gray-900">Accès & Identifiants</h3>
          <p className="text-sm text-gray-500 mt-0.5">Clés API, tokens et accès aux services du client</p>
        </div>
        {!showForm && (
          <Button onClick={() => setShowForm(true)} size="sm">
            <Plus className="h-4 w-4 mr-2" />
            Ajouter
          </Button>
        )}
      </div>

      {showForm && (
        <div className="bg-white border-2 border-blue-100 rounded-xl shadow-sm p-5">
          <h4 className="font-semibold text-gray-800 mb-4">
            {editingId ? 'Modifier l\'accès' : 'Nouvel accès'}
          </h4>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Nom / Libellé <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={form.nom}
                  onChange={e => setForm(f => ({ ...f, nom: e.target.value }))}
                  placeholder="ex: soleana-bienetre, Token GitHub..."
                  required
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Type</label>
                <select
                  value={form.type}
                  onChange={e => setForm(f => ({ ...f, type: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {TYPE_OPTIONS.map(o => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Valeur / Clé <span className="text-red-500">*</span>
                </label>
                <textarea
                  value={form.valeur}
                  onChange={e => setForm(f => ({ ...f, valeur: e.target.value }))}
                  rows={3}
                  placeholder="Collez ici la clé API, le token, l'URL ou le mot de passe..."
                  required
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
                <textarea
                  value={form.notes}
                  onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
                  rows={2}
                  placeholder="Expiration, contexte, instructions..."
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" variant="outline" onClick={cancel}>
                <X className="h-4 w-4 mr-1" />Annuler
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Enregistrement...' : editingId ? 'Mettre à jour' : 'Enregistrer'}
              </Button>
            </div>
          </form>
        </div>
      )}

      {items.length === 0 && !showForm ? (
        <Card>
          <CardContent className="py-14 text-center">
            <Key className="h-10 w-10 text-gray-300 mx-auto mb-3" />
            <p className="text-gray-500 font-medium">Aucun accès enregistré</p>
            <p className="text-gray-400 text-sm mt-1">Ajoutez les clés API, tokens et identifiants du client</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-5">
          {Object.entries(grouped).map(([cat, creds]) => (
            <div key={cat}>
              <div className="flex items-center gap-2 mb-2">
                <span className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${CATEGORY_COLORS[cat] || CATEGORY_COLORS['Autre']}`}>
                  {cat}
                </span>
                <span className="text-xs text-gray-400">{creds.length} entrée{creds.length > 1 ? 's' : ''}</span>
              </div>
              <div className="space-y-2">
                {creds.map(c => {
                  const isExpanded = expanded === c.id;
                  const isVisible = visible[c.id];
                  return (
                    <div key={c.id} className="bg-white border border-gray-200 rounded-lg overflow-hidden hover:border-gray-300 transition-colors">
                      <div
                        className="flex items-center justify-between px-4 py-3 cursor-pointer"
                        onClick={() => setExpanded(isExpanded ? null : c.id)}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="h-7 w-7 rounded bg-gray-100 flex items-center justify-center shrink-0">
                            <Key className="h-3.5 w-3.5 text-gray-500" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-gray-900 truncate">{c.nom}</p>
                            <p className="text-xs text-gray-400">{getTypeLabel(c.type)}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0 ml-3">
                          <button
                            onClick={e => { e.stopPropagation(); handleEdit(c); }}
                            className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={e => { e.stopPropagation(); handleDelete(c.id); }}
                            className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                          {isExpanded ? <ChevronUp className="h-4 w-4 text-gray-400" /> : <ChevronDown className="h-4 w-4 text-gray-400" />}
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="border-t border-gray-100 px-4 py-3 bg-gray-50 space-y-3">
                          <div>
                            <p className="text-xs text-gray-500 mb-1.5">Valeur</p>
                            <div className="flex items-center gap-2 bg-white border border-gray-200 rounded-lg px-3 py-2">
                              <span className={`text-sm font-mono flex-1 break-all ${isVisible ? 'text-gray-800' : 'text-gray-400 select-none'}`}>
                                {isVisible ? c.valeur : '••••••••••••••••••••••••••••••••'}
                              </span>
                              <button
                                onClick={() => setVisible(v => ({ ...v, [c.id]: !v[c.id] }))}
                                className="text-gray-400 hover:text-gray-600 p-1 rounded transition-colors shrink-0"
                              >
                                {isVisible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                              </button>
                              <button
                                onClick={() => copyVal(c.valeur, c.id)}
                                className="text-gray-400 hover:text-blue-600 p-1 rounded transition-colors shrink-0"
                              >
                                {copied === c.id ? <Check className="h-4 w-4 text-green-500" /> : <Copy className="h-4 w-4" />}
                              </button>
                            </div>
                          </div>
                          {c.notes && (
                            <div>
                              <p className="text-xs text-gray-500 mb-1">Notes</p>
                              <p className="text-sm text-gray-700 whitespace-pre-wrap">{c.notes}</p>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
