// @ts-nocheck -- code importé de Crm-wfy, typage à nettoyer progressivement
import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { Card, CardHeader, CardTitle, CardContent } from './ui/Card';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { Phone, Mail, MessageSquare, Calendar, Users, Plus, X, Clock, CreditCard as Edit, Trash2, Sparkles, Loader2 } from 'lucide-react';
import { formatDate } from '../utils/format';

interface Exchange {
  id: string;
  client_id: string;
  type_echange: 'appel' | 'email' | 'message' | 'reunion' | 'autre';
  date_echange: string;
  objet: string;
  notes: string;
  duree_minutes: number | null;
  created_by: string;
  created_at: string;
  created_by_profile?: {
    prenom: string;
    nom: string;
  };
}

interface ExchangesTabProps {
  clientId: string;
}

const EXCHANGE_TYPES = [
  { value: 'appel', label: 'Appel téléphonique', icon: Phone, color: 'text-blue-600', bg: 'bg-blue-50' },
  { value: 'email', label: 'Email', icon: Mail, color: 'text-green-600', bg: 'bg-green-50' },
  { value: 'message', label: 'Message', icon: MessageSquare, color: 'text-purple-600', bg: 'bg-purple-50' },
  { value: 'reunion', label: 'Réunion', icon: Users, color: 'text-orange-600', bg: 'bg-orange-50' },
  { value: 'autre', label: 'Autre', icon: Calendar, color: 'text-gray-600', bg: 'bg-gray-50' },
];

export const ExchangesTab: React.FC<ExchangesTabProps> = ({ clientId }) => {
  const { user } = useAuth();
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [reformulating, setReformulating] = useState<'objet' | 'notes' | null>(null);
  const [formData, setFormData] = useState({
    type_echange: 'appel' as const,
    date_echange: new Date().toISOString().slice(0, 16),
    objet: '',
    notes: '',
    duree_minutes: '',
  });

  useEffect(() => {
    loadExchanges();
  }, [clientId]);

  const loadExchanges = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('echanges')
        .select('*')
        .eq('client_id', clientId)
        .order('date_echange', { ascending: false });

      if (error) throw error;
      setExchanges(data || []);
    } catch (error) {
      console.error('Error loading exchanges:', error);
    } finally {
      setLoading(false);
    }
  };

  const reformulate = async (field: 'objet' | 'notes') => {
    const text = field === 'objet' ? formData.objet : formData.notes;
    if (!text.trim()) return;
    setReformulating(field);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/reformulate-text`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${session?.access_token}`,
          },
          body: JSON.stringify({ text, type: field }),
        }
      );
      const json = await res.json();
      if (json.result) {
        setFormData(prev => ({ ...prev, [field]: json.result }));
      }
    } catch (err) {
      console.error('Reformulation error:', err);
    } finally {
      setReformulating(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);

    if (!user?.id) {
      setSaveError('Vous devez être connecté pour enregistrer un échange.');
      return;
    }

    const exchangeData = {
      client_id: clientId,
      type_echange: formData.type_echange,
      date_echange: formData.date_echange,
      objet: formData.objet,
      notes: formData.notes,
      duree_minutes: formData.duree_minutes ? parseInt(formData.duree_minutes) : null,
      created_by: user.id,
    };

    if (editingId) {
      const { error } = await supabase
        .from('echanges')
        .update(exchangeData)
        .eq('id', editingId);
      if (error) {
        setSaveError(`Erreur : ${error.message}`);
        return;
      }
    } else {
      const { error } = await supabase
        .from('echanges')
        .insert([exchangeData]);
      if (error) {
        setSaveError(`Erreur : ${error.message}`);
        return;
      }
    }

    setShowForm(false);
    setEditingId(null);
    resetForm();
    loadExchanges();
  };

  const handleEdit = (exchange: Exchange) => {
    setEditingId(exchange.id);
    setFormData({
      type_echange: exchange.type_echange,
      date_echange: new Date(exchange.date_echange).toISOString().slice(0, 16),
      objet: exchange.objet,
      notes: exchange.notes,
      duree_minutes: exchange.duree_minutes?.toString() || '',
    });
    setShowForm(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Êtes-vous sûr de vouloir supprimer cet échange ?')) return;

    try {
      const { error } = await supabase
        .from('echanges')
        .delete()
        .eq('id', id);

      if (error) throw error;
      loadExchanges();
    } catch (error) {
      console.error('Error deleting exchange:', error);
    }
  };

  const resetForm = () => {
    setFormData({
      type_echange: 'appel',
      date_echange: new Date().toISOString().slice(0, 16),
      objet: '',
      notes: '',
      duree_minutes: '',
    });
  };

  const handleCancel = () => {
    setShowForm(false);
    setEditingId(null);
    setSaveError(null);
    resetForm();
  };

  const getExchangeTypeInfo = (type: string) => {
    return EXCHANGE_TYPES.find(t => t.value === type) || EXCHANGE_TYPES[4];
  };

  if (loading) {
    return <div className="text-center py-8 text-gray-500">Chargement...</div>;
  }

  return (
    <div className="space-y-6">
      {!showForm && (
        <div className="flex justify-end">
          <Button onClick={() => setShowForm(true)} size="sm">
            <Plus className="h-4 w-4 mr-2" />
            Nouvel échange
          </Button>
        </div>
      )}

      {showForm && (
        <Card className="shadow-sm">
          <CardHeader className="bg-slate-50">
            <div className="flex items-center justify-between">
              <CardTitle>{editingId ? 'Modifier l\'échange' : 'Nouvel échange'}</CardTitle>
              <button
                onClick={handleCancel}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </CardHeader>
          <CardContent className="pt-6">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Type d'échange *
                  </label>
                  <select
                    value={formData.type_echange}
                    onChange={(e) => setFormData({ ...formData, type_echange: e.target.value as any })}
                    required
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                  >
                    {EXCHANGE_TYPES.map((type) => (
                      <option key={type.value} value={type.value}>
                        {type.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Date et heure *
                  </label>
                  <input
                    type="datetime-local"
                    value={formData.date_echange}
                    onChange={(e) => setFormData({ ...formData, date_echange: e.target.value })}
                    required
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Objet *</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={formData.objet}
                    onChange={(e) => setFormData({ ...formData, objet: e.target.value })}
                    required
                    placeholder="Sujet de l'échange"
                    className="flex-1 px-3 py-2 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => reformulate('objet')}
                    disabled={!formData.objet.trim() || reformulating !== null}
                    title="Reformuler avec l'IA"
                    className="flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-blue-600 bg-blue-50 border border-blue-200 rounded-xl hover:bg-blue-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                  >
                    {reformulating === 'objet' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                    IA
                  </button>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-sm font-medium text-gray-700">Notes</label>
                  <button
                    type="button"
                    onClick={() => reformulate('notes')}
                    disabled={!formData.notes.trim() || reformulating !== null}
                    title="Reformuler avec l'IA"
                    className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-blue-600 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    {reformulating === 'notes' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                    Reformuler avec l'IA
                  </button>
                </div>
                <textarea
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  rows={4}
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="Détails de l'échange..."
                />
              </div>

              {(formData.type_echange === 'appel' || formData.type_echange === 'reunion') && (
                <Input
                  label="Durée (minutes)"
                  type="number"
                  value={formData.duree_minutes}
                  onChange={(e) => setFormData({ ...formData, duree_minutes: e.target.value })}
                  placeholder="30"
                />
              )}

              {saveError && (
                <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-4 py-3">
                  {saveError}
                </div>
              )}

              <div className="flex justify-end space-x-3 pt-4">
                <Button type="button" variant="secondary" onClick={handleCancel}>
                  Annuler
                </Button>
                <Button type="submit">
                  {editingId ? 'Mettre à jour' : 'Créer'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <div className="space-y-4">
        {exchanges.length === 0 ? (
          <Card className="shadow-sm">
            <CardContent className="py-12 text-center text-gray-500">
              Aucun échange enregistré pour le moment
            </CardContent>
          </Card>
        ) : (
          <div className="relative">
            <div className="absolute left-8 top-0 bottom-0 w-0.5 bg-gray-200"></div>

            {exchanges.map((exchange) => {
              const typeInfo = getExchangeTypeInfo(exchange.type_echange);
              const Icon = typeInfo.icon;

              return (
                <div key={exchange.id} className="relative pl-20 pb-8">
                  <div className={`absolute left-4 w-8 h-8 rounded-full ${typeInfo.bg} flex items-center justify-center border-4 border-white shadow`}>
                    <Icon className={`h-4 w-4 ${typeInfo.color}`} />
                  </div>

                  <Card className="shadow-sm hover:shadow-sm transition-shadow">
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between mb-2">
                        <div className="flex-1">
                          <div className="flex items-center space-x-2 mb-1">
                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${typeInfo.bg} ${typeInfo.color}`}>
                              {typeInfo.label}
                            </span>
                            {exchange.duree_minutes && (
                              <span className="inline-flex items-center text-xs text-gray-500">
                                <Clock className="h-3 w-3 mr-1" />
                                {exchange.duree_minutes} min
                              </span>
                            )}
                          </div>
                          <h4 className="text-lg font-semibold text-gray-900">
                            {exchange.objet}
                          </h4>
                        </div>

                        {user?.id === exchange.created_by && (
                          <div className="flex space-x-2">
                            <button
                              onClick={() => handleEdit(exchange)}
                              className="text-gray-400 hover:text-indigo-600 transition-colors"
                            >
                              <Edit className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => handleDelete(exchange.id)}
                              className="text-gray-400 hover:text-red-600 transition-colors"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        )}
                      </div>

                      {exchange.notes && (
                        <p className="text-gray-700 mb-3 whitespace-pre-wrap">
                          {exchange.notes}
                        </p>
                      )}

                      <div className="flex items-center justify-between text-xs text-gray-500">
                        <span>{formatDate(exchange.date_echange)}</span>
                        {exchange.created_by_profile && (
                          <span>
                            Par {exchange.created_by_profile.prenom} {exchange.created_by_profile.nom}
                          </span>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
