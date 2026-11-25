// @ts-nocheck -- code importé de Crm-wfy, typage à nettoyer progressivement
import React, { useState, useEffect } from 'react';
import { DeleteMetricButton } from './DeleteMetricButton';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { Card, CardHeader, CardTitle, CardContent } from './ui/Card';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { Plus, X, TrendingUp, LineChart } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { formatDate } from '../utils/format';

interface SeoMetric {
  id: string;
  date: string;
  source: string;
  trafic_organique: number;
  impressions: number;
  clics: number;
  position_moyenne: number | null;
  pages_indexees: number | null;
  backlinks: number | null;
  notes: string | null;
}

interface Props {
  clientId: string;
}

export const SeoTab: React.FC<Props> = ({ clientId }) => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [items, setItems] = useState<SeoMetric[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState({
    date: new Date().toISOString().split('T')[0],
    source: 'manuel' as const,
    trafic_organique: '',
    impressions: '',
    clics: '',
    position_moyenne: '',
    pages_indexees: '',
    backlinks: '',
    notes: '',
  });

  useEffect(() => {
    loadItems();
  }, [clientId]);

  const loadItems = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('seo_metrics')
        .select('*')
        .eq('client_id', clientId)
        .order('date', { ascending: false });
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
      const { error } = await supabase
        .from('seo_metrics')
        .insert([{
          client_id: clientId,
          date: formData.date,
          source: formData.source,
          trafic_organique: parseInt(formData.trafic_organique) || 0,
          impressions: parseInt(formData.impressions) || 0,
          clics: parseInt(formData.clics) || 0,
          position_moyenne: formData.position_moyenne ? parseFloat(formData.position_moyenne) : null,
          pages_indexees: formData.pages_indexees ? parseInt(formData.pages_indexees) : null,
          backlinks: formData.backlinks ? parseInt(formData.backlinks) : null,
          notes: formData.notes || null,
        }]);

      if (error) throw error;
      setShowForm(false);
      setFormData({
        date: new Date().toISOString().split('T')[0],
        source: 'manuel',
        trafic_organique: '',
        impressions: '',
        clics: '',
        position_moyenne: '',
        pages_indexees: '',
        backlinks: '',
        notes: '',
      });
      loadItems();
    } catch (error) {
      console.error('Error:', error);
    }
  };

  if (loading) return <div className="text-center py-8">Chargement...</div>;

  return (
    <div className="space-y-6">
      {!showForm && (
        <div className="flex justify-end gap-2">
          {items.length > 0 && !showForm && (
            <Button variant="secondary" onClick={() => navigate(`/seo/${clientId}`)}>
              <LineChart className="h-4 w-4 mr-2" />
              Voir l'évolution
            </Button>
          )}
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
              <CardTitle>Nouvelles métriques SEO</CardTitle>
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
                  <label className="block text-sm font-medium text-gray-700 mb-1">Source</label>
                  <select
                    value={formData.source}
                    onChange={(e) => setFormData({ ...formData, source: e.target.value as any })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="manuel">Manuel</option>
                    <option value="gsc">Google Search Console</option>
                    <option value="ga4">Google Analytics 4</option>
                    <option value="autre">Autre</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Input
                  label="Trafic organique"
                  type="number"
                  value={formData.trafic_organique}
                  onChange={(e) => setFormData({ ...formData, trafic_organique: e.target.value })}
                  placeholder="0"
                />
                <Input
                  label="Impressions"
                  type="number"
                  value={formData.impressions}
                  onChange={(e) => setFormData({ ...formData, impressions: e.target.value })}
                  placeholder="0"
                />
                <Input
                  label="Clics"
                  type="number"
                  value={formData.clics}
                  onChange={(e) => setFormData({ ...formData, clics: e.target.value })}
                  placeholder="0"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Input
                  label="Position moyenne"
                  type="number"
                  step="0.1"
                  value={formData.position_moyenne}
                  onChange={(e) => setFormData({ ...formData, position_moyenne: e.target.value })}
                  placeholder="0.0"
                />
                <Input
                  label="Pages indexées"
                  type="number"
                  value={formData.pages_indexees}
                  onChange={(e) => setFormData({ ...formData, pages_indexees: e.target.value })}
                  placeholder="0"
                />
                <Input
                  label="Backlinks"
                  type="number"
                  value={formData.backlinks}
                  onChange={(e) => setFormData({ ...formData, backlinks: e.target.value })}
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
              Aucune métrique SEO
            </CardContent>
          </Card>
        ) : (
          items.map((item) => (
            <Card key={item.id} className="relative hover:shadow-sm transition-shadow">
              <DeleteMetricButton table="seo_metrics" id={item.id} label={`SEO du ${formatDate(item.date)}`} onDeleted={loadItems} className="absolute right-3 top-3" />
              <CardContent className="p-6">
                <div className="flex items-start space-x-3 mb-4">
                  <TrendingUp className="h-6 w-6 text-indigo-600 mt-1" />
                  <div>
                    <h3 className="text-lg font-semibold">{formatDate(item.date)}</h3>
                    <p className="text-xs text-gray-500">Source: {item.source}</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                  <div>
                    <p className="text-xs text-gray-500">Trafic organique</p>
                    <p className="text-xl font-semibold text-indigo-600">{item.trafic_organique}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500">Impressions</p>
                    <p className="text-xl font-semibold text-indigo-600">{item.impressions}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500">Clics</p>
                    <p className="text-xl font-semibold text-indigo-600">{item.clics}</p>
                  </div>
                  {item.position_moyenne && (
                    <div>
                      <p className="text-xs text-gray-500">Position moyenne</p>
                      <p className="text-xl font-semibold text-indigo-600">{item.position_moyenne}</p>
                    </div>
                  )}
                  {item.pages_indexees && (
                    <div>
                      <p className="text-xs text-gray-500">Pages indexées</p>
                      <p className="text-xl font-semibold text-indigo-600">{item.pages_indexees}</p>
                    </div>
                  )}
                  {item.backlinks && (
                    <div>
                      <p className="text-xs text-gray-500">Backlinks</p>
                      <p className="text-xl font-semibold text-indigo-600">{item.backlinks}</p>
                    </div>
                  )}
                </div>

                {item.notes && (
                  <p className="text-sm text-gray-600 mt-4 pt-4 border-t">{item.notes}</p>
                )}
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
};
