// @ts-nocheck -- code importé de Crm-wfy, typage à nettoyer progressivement
import React, { useState, useEffect } from 'react';
import { DeleteMetricButton } from './DeleteMetricButton';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { Card, CardHeader, CardTitle, CardContent } from './ui/Card';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { Plus, X, Share2 } from 'lucide-react';
import { formatDate } from '../utils/format';

interface SocialMetric {
  id: string;
  date: string;
  reseau: string;
  nombre_posts: number;
  nombre_visuels_fournis: number;
  nombre_articles_blog_publies: number;
  notes: string | null;
}

interface Props {
  clientId: string;
}

const RESEAUX = [
  { value: 'instagram', label: 'Instagram' },
  { value: 'facebook', label: 'Facebook' },
  { value: 'linkedin', label: 'LinkedIn' },
  { value: 'autre', label: 'Autre' },
];

export const SocialTab: React.FC<Props> = ({ clientId }) => {
  const { user } = useAuth();
  const [items, setItems] = useState<SocialMetric[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState({
    date: new Date().toISOString().split('T')[0],
    reseau: 'instagram' as const,
    nombre_posts: '',
    nombre_visuels_fournis: '',
    nombre_articles_blog_publies: '',
    notes: '',
  });

  useEffect(() => {
    loadItems();
  }, [clientId]);

  const loadItems = async () => {
    try {
      setLoading(true);
      setErrorMessage('');
      const { data, error } = await supabase
        .from('social_metrics')
        .select('*')
        .eq('client_id', clientId)
        .order('date', { ascending: false });
      if (error) throw error;
      setItems(data || []);
    } catch (error) {
      console.error('Error:', error);
      setErrorMessage('Impossible de charger les métriques réseaux sociaux. Réessayez en actualisant la page.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) return;

    try {
      setErrorMessage('');
      const { error } = await supabase
        .from('social_metrics')
        .insert([{
          client_id: clientId,
          date: formData.date,
          reseau: formData.reseau,
          nombre_posts: parseInt(formData.nombre_posts) || 0,
          nombre_visuels_fournis: parseInt(formData.nombre_visuels_fournis) || 0,
          nombre_articles_blog_publies: parseInt(formData.nombre_articles_blog_publies) || 0,
          notes: formData.notes || null,
          source: 'manuel',
        }]);

      if (error) throw error;
      setShowForm(false);
      setFormData({
        date: new Date().toISOString().split('T')[0],
        reseau: 'instagram',
        nombre_posts: '',
        nombre_visuels_fournis: '',
        nombre_articles_blog_publies: '',
        notes: '',
      });
      loadItems();
    } catch (error) {
      console.error('Error:', error);
      setErrorMessage("Impossible d'enregistrer les métriques. Veuillez réessayer.");
    }
  };

  if (loading) return <div className="text-center py-8">Chargement...</div>;

  return (
    <div className="space-y-6">
      {errorMessage && <p role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-700">{errorMessage}</p>}
      {!showForm && (
        <div className="flex justify-end">
          <Button onClick={() => setShowForm(true)} size="sm">
            <Plus className="h-4 w-4 mr-2" />
            Ajouter des métriques
          </Button>
        </div>
      )}

      {showForm && (
        <Card className="shadow-sm">
          <CardHeader className="bg-slate-50">
            <div className="flex justify-between items-center">
              <CardTitle>Nouvelles métriques réseaux sociaux</CardTitle>
              <button onClick={() => setShowForm(false)}>
                <X className="h-5 w-5" />
              </button>
            </div>
          </CardHeader>
          <CardContent className="pt-6">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Input
                  label="Date *"
                  type="date"
                  value={formData.date}
                  onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                  required
                />
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Réseau *</label>
                  <select
                    value={formData.reseau}
                    onChange={(e) => setFormData({ ...formData, reseau: e.target.value as any })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    required
                  >
                    {RESEAUX.map((r) => (
                      <option key={r.value} value={r.value}>{r.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Input
                  label="Nombre de posts"
                  type="number"
                  value={formData.nombre_posts}
                  onChange={(e) => setFormData({ ...formData, nombre_posts: e.target.value })}
                  placeholder="0"
                />
                <Input
                  label="Visuels fournis"
                  type="number"
                  value={formData.nombre_visuels_fournis}
                  onChange={(e) => setFormData({ ...formData, nombre_visuels_fournis: e.target.value })}
                  placeholder="0"
                />
                <Input
                  label="Articles blog publiés"
                  type="number"
                  value={formData.nombre_articles_blog_publies}
                  onChange={(e) => setFormData({ ...formData, nombre_articles_blog_publies: e.target.value })}
                  placeholder="0"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
                <textarea
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  rows={3}
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder="Notes supplémentaires..."
                />
              </div>

              <div className="flex justify-end space-x-3">
                <Button type="button" variant="secondary" onClick={() => setShowForm(false)}>
                  Annuler
                </Button>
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
              Aucune métrique réseaux sociaux
            </CardContent>
          </Card>
        ) : (
          items.map((item) => {
            const reseau = RESEAUX.find(r => r.value === item.reseau);
            return (
              <Card key={item.id} className="relative hover:shadow-sm transition-shadow">
                <DeleteMetricButton table="social_metrics" id={item.id} label={`${reseau?.label ?? 'Réseau'} du ${formatDate(item.date)}`} onDeleted={loadItems} className="absolute right-3 top-3" />
                <CardContent className="p-6">
                  <div className="flex items-start space-x-3 mb-4">
                    <Share2 className="h-6 w-6 text-indigo-600 mt-1" />
                    <div>
                      <h3 className="text-lg font-semibold">{formatDate(item.date)}</h3>
                      <p className="text-sm text-gray-600">{reseau?.label}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-4">
                    <div>
                      <p className="text-xs text-gray-500">Posts</p>
                      <p className="text-2xl font-semibold text-indigo-600">{item.nombre_posts}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500">Visuels fournis</p>
                      <p className="text-2xl font-semibold text-indigo-600">{item.nombre_visuels_fournis}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500">Articles blog</p>
                      <p className="text-2xl font-semibold text-indigo-600">{item.nombre_articles_blog_publies}</p>
                    </div>
                  </div>

                  {item.notes && (
                    <p className="text-sm text-gray-600 mt-4 pt-4 border-t">{item.notes}</p>
                  )}
                </CardContent>
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
};
