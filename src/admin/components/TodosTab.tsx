// @ts-nocheck -- code importé de Crm-wfy, typage à nettoyer progressivement
import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { Card, CardHeader, CardTitle, CardContent } from './ui/Card';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { Plus, X, Edit, Trash2, CheckSquare, Square } from 'lucide-react';
import { formatDate } from '../utils/format';

interface Todo {
  id: string;
  titre: string;
  description: string | null;
  statut: 'a_faire' | 'en_cours' | 'termine';
  created_at: string;
}

interface Props {
  clientId: string;
}

const STATUTS = [
  { value: 'a_faire', label: 'À faire', color: 'bg-gray-100 text-gray-800' },
  { value: 'en_cours', label: 'En cours', color: 'bg-blue-100 text-blue-800' },
  { value: 'termine', label: 'Terminé', color: 'bg-green-100 text-green-800' },
];

export const TodosTab: React.FC<Props> = ({ clientId }) => {
  const { user } = useAuth();
  const [items, setItems] = useState<Todo[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState({ titre: '', description: '', statut: 'a_faire' as const });

  useEffect(() => {
    loadItems();
  }, [clientId]);

  const loadItems = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('client_todos')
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
          .from('client_todos')
          .update({ ...formData })
          .eq('id', editingId);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('client_todos')
          .insert([{ ...formData, client_id: clientId, created_by_user_id: user.id }]);
        if (error) throw error;
      }
      setShowForm(false);
      setEditingId(null);
      setFormData({ titre: '', description: '', statut: 'a_faire' });
      loadItems();
    } catch (error) {
      console.error('Error:', error);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Supprimer cette tâche ?')) return;
    try {
      const { error } = await supabase.from('client_todos').delete().eq('id', id);
      if (error) throw error;
      loadItems();
    } catch (error) {
      console.error('Error:', error);
    }
  };

  const toggleStatus = async (item: Todo) => {
    const newStatut = item.statut === 'termine' ? 'a_faire' : 'termine';
    try {
      const { error } = await supabase
        .from('client_todos')
        .update({ statut: newStatut })
        .eq('id', item.id);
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
            Nouvelle tâche
          </Button>
        </div>
      )}

      {showForm && (
        <Card className="shadow-sm">
          <CardHeader className="bg-slate-50">
            <div className="flex justify-between items-center">
              <CardTitle>{editingId ? 'Modifier' : 'Nouvelle tâche'}</CardTitle>
              <button onClick={() => { setShowForm(false); setEditingId(null); setFormData({ titre: '', description: '', statut: 'a_faire' }); }}>
                <X className="h-5 w-5" />
              </button>
            </div>
          </CardHeader>
          <CardContent className="pt-6">
            <form onSubmit={handleSubmit} className="space-y-4">
              <Input label="Titre *" value={formData.titre} onChange={(e) => setFormData({ ...formData, titre: e.target.value })} required />
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <textarea value={formData.description} onChange={(e) => setFormData({ ...formData, description: e.target.value })} rows={4} className="w-full px-3 py-2 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Statut</label>
                <select value={formData.statut} onChange={(e) => setFormData({ ...formData, statut: e.target.value as any })} className="w-full px-3 py-2 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500">
                  {STATUTS.map((s) => (<option key={s.value} value={s.value}>{s.label}</option>))}
                </select>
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
              Aucune tâche
            </CardContent>
          </Card>
        ) : (
          items.map((item) => {
            const statut = STATUTS.find(s => s.value === item.statut) || STATUTS[0];
            return (
              <Card key={item.id} className="shadow-sm hover:shadow-sm transition-shadow">
                <CardContent className="p-6">
                  <div className="flex items-start space-x-4">
                    <button onClick={() => toggleStatus(item)} className="mt-1">
                      {item.statut === 'termine' ?
                        <CheckSquare className="h-6 w-6 text-green-600" /> :
                        <Square className="h-6 w-6 text-gray-400" />
                      }
                    </button>
                    <div className="flex-1">
                      <div className="flex items-center space-x-2 mb-2">
                        <h3 className={`text-lg font-semibold ${item.statut === 'termine' ? 'line-through text-gray-500' : ''}`}>
                          {item.titre}
                        </h3>
                        <span className={`px-2 py-1 rounded-full text-xs ${statut.color}`}>{statut.label}</span>
                      </div>
                      {item.description && <p className="text-gray-700 mb-2">{item.description}</p>}
                      <p className="text-xs text-gray-500">Créé le {formatDate(item.created_at)}</p>
                    </div>
                    <div className="flex space-x-2">
                      <button onClick={() => { setEditingId(item.id); setFormData({ titre: item.titre, description: item.description || '', statut: item.statut }); setShowForm(true); }} className="text-gray-400 hover:text-indigo-600">
                        <Edit className="h-4 w-4" />
                      </button>
                      <button onClick={() => handleDelete(item.id)} className="text-gray-400 hover:text-red-600">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
};
