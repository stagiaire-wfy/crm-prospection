// @ts-nocheck -- code importé de Crm-wfy, typage à nettoyer progressivement
import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { Card, CardHeader, CardTitle, CardContent } from './ui/Card';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { Plus, X, Edit, Trash2, FileText } from 'lucide-react';
import { formatDate } from '../utils/format';

interface CahierCharges {
  id: string;
  titre: string;
  contenu: string;
  created_at: string;
}

interface Props {
  clientId: string;
}

export const CahierChargesTab: React.FC<Props> = ({ clientId }) => {
  const { user } = useAuth();
  const [items, setItems] = useState<CahierCharges[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState({ titre: '', contenu: '' });

  useEffect(() => {
    loadItems();
  }, [clientId]);

  const loadItems = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('cahiers_des_charges')
        .select('*')
        .eq('client_id', clientId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      setItems(data || []);
    } catch (error) {
      console.error('Error:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) return;

    try {
      if (editingId) {
        const { error } = await supabase
          .from('cahiers_des_charges')
          .update({ ...formData })
          .eq('id', editingId);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('cahiers_des_charges')
          .insert([{ ...formData, client_id: clientId }]);
        if (error) throw error;
      }
      setShowForm(false);
      setEditingId(null);
      setFormData({ titre: '', contenu: '' });
      loadItems();
    } catch (error) {
      console.error('Error:', error);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Supprimer ce cahier des charges ?')) return;
    try {
      const { error } = await supabase.from('cahiers_des_charges').delete().eq('id', id);
      if (error) throw error;
      loadItems();
    } catch (error) {
      console.error('Error:', error);
    }
  };

  if (loading) return <div className="text-center py-8">Chargement...</div>;

  return (
    <div className="space-y-6">
      {!showForm && (
        <div className="flex justify-end">
          <Button onClick={() => setShowForm(true)} size="sm">
            <Plus className="h-4 w-4 mr-2" />
            Nouveau cahier
          </Button>
        </div>
      )}

      {showForm && (
        <Card className="shadow-sm">
          <CardHeader className="bg-slate-50">
            <div className="flex justify-between items-center">
              <CardTitle>{editingId ? 'Modifier' : 'Nouveau cahier des charges'}</CardTitle>
              <button onClick={() => { setShowForm(false); setEditingId(null); setFormData({ titre: '', contenu: '' }); }}>
                <X className="h-5 w-5" />
              </button>
            </div>
          </CardHeader>
          <CardContent className="pt-6">
            <form onSubmit={handleSubmit} className="space-y-4">
              <Input label="Titre *" value={formData.titre} onChange={(e) => setFormData({ ...formData, titre: e.target.value })} required />
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Contenu</label>
                <textarea value={formData.contenu} onChange={(e) => setFormData({ ...formData, contenu: e.target.value })} rows={8} className="w-full px-3 py-2 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500" />
              </div>
              <div className="flex justify-end space-x-3">
                <Button type="button" variant="secondary" onClick={() => { setShowForm(false); setEditingId(null); }}>Annuler</Button>
                <Button type="submit">Enregistrer</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4">
        {items.length === 0 ? (
          <Card className="shadow-sm">
            <CardContent className="py-12 text-center text-gray-500">
              Aucun cahier des charges
            </CardContent>
          </Card>
        ) : (
          items.map((item) => (
            <Card key={item.id} className="shadow-sm hover:shadow-sm transition-shadow">
              <CardContent className="p-6">
                <div className="flex justify-between items-start">
                  <div className="flex-1">
                    <div className="flex items-center space-x-2 mb-2">
                      <FileText className="h-5 w-5 text-indigo-600" />
                      <h3 className="text-lg font-semibold">{item.titre}</h3>
                    </div>
                    {item.contenu && <p className="text-gray-700 whitespace-pre-wrap mb-2">{item.contenu}</p>}
                    <p className="text-xs text-gray-500">Créé le {formatDate(item.created_at)}</p>
                  </div>
                  <div className="flex space-x-2">
                    <button onClick={() => { setEditingId(item.id); setFormData({ titre: item.titre, contenu: item.contenu }); setShowForm(true); }} className="text-gray-400 hover:text-indigo-600">
                      <Edit className="h-4 w-4" />
                    </button>
                    <button onClick={() => handleDelete(item.id)} className="text-gray-400 hover:text-red-600">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
};
