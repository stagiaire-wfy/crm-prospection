// @ts-nocheck -- code importé de Crm-wfy, typage à nettoyer progressivement
import React, { useState, useEffect } from 'react';
import { DeleteMetricButton } from '../components/DeleteMetricButton';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { TrendingUp, Minus, Plus, X } from 'lucide-react';
import { formatDate } from '../utils/format';

interface SeoMetric {
  id: string;
  date: string;
  trafic_organique: number;
  impressions: number;
  clics: number;
  position_moyenne: number | null;
  client_id: string;
  clients: {
    prenom: string;
    nom: string;
    entreprise: string | null;
  };
}

interface Client {
  id: string;
  prenom: string;
  nom: string;
  entreprise: string | null;
}

export const SeoPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [items, setItems] = useState<SeoMetric[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [stats, setStats] = useState({
    totalTrafic: 0,
    totalImpressions: 0,
    totalClics: 0,
    avgPosition: 0,
  });
  const [formData, setFormData] = useState({
    client_id: '',
    date: new Date().toISOString().split('T')[0],
    trafic_organique: '',
    impressions: '',
    clics: '',
    position_moyenne: '',
  });

  useEffect(() => {
    loadItems();
    loadClients();
  }, []);

  const loadItems = async () => {
    try {
      const { data, error } = await supabase
        .from('seo_metrics')
        .select('*, clients(prenom, nom, entreprise)')
        .order('date', { ascending: false })
        .limit(50);
      if (error) throw error;

      setItems(data || []);

      if (data && data.length > 0) {
        const totalTrafic = data.reduce((sum, item) => sum + item.trafic_organique, 0);
        const totalImpressions = data.reduce((sum, item) => sum + item.impressions, 0);
        const totalClics = data.reduce((sum, item) => sum + item.clics, 0);
        const positionsCount = data.filter(item => item.position_moyenne !== null).length;
        const avgPosition = positionsCount > 0
          ? data.reduce((sum, item) => sum + (item.position_moyenne || 0), 0) / positionsCount
          : 0;

        setStats({ totalTrafic, totalImpressions, totalClics, avgPosition });
      }
    } catch (error) {
      console.error('Error:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadClients = async () => {
    try {
      const { data, error } = await supabase
        .from('clients')
        .select('id, prenom, nom, entreprise')
        .order('nom', { ascending: true });
      if (error) throw error;
      setClients(data || []);
    } catch (error) {
      console.error('Error:', error);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) return;

    try {
      const { error } = await supabase
        .from('seo_metrics')
        .insert([{
          client_id: formData.client_id,
          date: formData.date,
          trafic_organique: parseInt(formData.trafic_organique),
          impressions: parseInt(formData.impressions),
          clics: parseInt(formData.clics),
          position_moyenne: formData.position_moyenne ? parseFloat(formData.position_moyenne) : null,
          created_by_user_id: user.id,
        }]);

      if (error) throw error;
      setShowForm(false);
      setFormData({
        client_id: '',
        date: new Date().toISOString().split('T')[0],
        trafic_organique: '',
        impressions: '',
        clics: '',
        position_moyenne: '',
      });
      loadItems();
    } catch (error) {
      console.error('Error:', error);
      alert('Erreur lors de l\'ajout des métriques SEO');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">Chargement...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">SEO</h1>
          <p className="mt-1 text-sm text-slate-500">Statistiques et métriques SEO</p>
        </div>
        {!showForm && (
          <Button onClick={() => setShowForm(true)}>
            <Plus className="h-4 w-4 mr-2" />
            Ajouter métriques
          </Button>
        )}
      </div>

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
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Client *</label>
                  <select
                    value={formData.client_id}
                    onChange={(e) => setFormData({ ...formData, client_id: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    required
                  >
                    <option value="">Sélectionner un client</option>
                    {clients.map((client) => (
                      <option key={client.id} value={client.id}>
                        {client.prenom} {client.nom} {client.entreprise ? `(${client.entreprise})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <Input
                  label="Date *"
                  type="date"
                  value={formData.date}
                  onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                  required
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Input
                  label="Trafic organique *"
                  type="number"
                  value={formData.trafic_organique}
                  onChange={(e) => setFormData({ ...formData, trafic_organique: e.target.value })}
                  required
                />
                <Input
                  label="Impressions *"
                  type="number"
                  value={formData.impressions}
                  onChange={(e) => setFormData({ ...formData, impressions: e.target.value })}
                  required
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Input
                  label="Clics *"
                  type="number"
                  value={formData.clics}
                  onChange={(e) => setFormData({ ...formData, clics: e.target.value })}
                  required
                />
                <Input
                  label="Position moyenne"
                  type="number"
                  step="0.1"
                  value={formData.position_moyenne}
                  onChange={(e) => setFormData({ ...formData, position_moyenne: e.target.value })}
                />
              </div>

              <div className="flex justify-end space-x-3">
                <Button type="button" variant="secondary" onClick={() => setShowForm(false)}>
                  Annuler
                </Button>
                <Button type="submit">Ajouter les métriques</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <Card className="shadow-sm">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Trafic organique total</p>
                <p className="text-2xl font-semibold text-gray-900 mt-1">
                  {stats.totalTrafic.toLocaleString()}
                </p>
              </div>
              <TrendingUp className="h-8 w-8 text-green-600" />
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Impressions totales</p>
                <p className="text-2xl font-semibold text-gray-900 mt-1">
                  {stats.totalImpressions.toLocaleString()}
                </p>
              </div>
              <TrendingUp className="h-8 w-8 text-blue-600" />
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Clics totaux</p>
                <p className="text-2xl font-semibold text-gray-900 mt-1">
                  {stats.totalClics.toLocaleString()}
                </p>
              </div>
              <TrendingUp className="h-8 w-8 text-indigo-600" />
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Position moyenne</p>
                <p className="text-2xl font-semibold text-gray-900 mt-1">
                  {stats.avgPosition > 0 ? stats.avgPosition.toFixed(1) : '-'}
                </p>
              </div>
              <Minus className="h-8 w-8 text-gray-600" />
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="shadow-sm">
        <CardContent className="p-6">
          <h2 className="text-xl font-semibold mb-4">Dernières métriques par client</h2>
          {items.length === 0 ? (
            <div className="py-12 text-center text-gray-500">
              Aucune métrique SEO
            </div>
          ) : (
            <div className="space-y-4">
              {items.map((item) => (
                <div
                  key={item.id}
                  onClick={() => navigate(`/seo/${item.client_id}`)}
                  className="relative flex items-center justify-between p-4 pr-14 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors cursor-pointer"
                >
                  <DeleteMetricButton table="seo_metrics" id={item.id} label={`${item.clients.prenom} ${item.clients.nom} · ${formatDate(item.date)}`} onDeleted={loadItems} className="absolute right-3 top-1/2 -translate-y-1/2" />
                  <div className="flex-1">
                    <div className="flex items-center space-x-3">
                      <div>
                        <p className="font-medium text-gray-900">
                          {item.clients.prenom} {item.clients.nom}
                        </p>
                        {item.clients.entreprise && (
                          <p className="text-sm text-gray-500">{item.clients.entreprise}</p>
                        )}
                        <p className="text-xs text-gray-400 mt-1">{formatDate(item.date)}</p>
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-4 gap-8 text-right">
                    <div>
                      <p className="text-xs text-gray-500">Trafic</p>
                      <p className="text-lg font-semibold text-indigo-600">{item.trafic_organique}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500">Impressions</p>
                      <p className="text-lg font-semibold text-indigo-600">{item.impressions.toLocaleString()}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500">Clics</p>
                      <p className="text-lg font-semibold text-indigo-600">{item.clics}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500">Position</p>
                      <p className="text-lg font-semibold text-indigo-600">
                        {item.position_moyenne ? item.position_moyenne.toFixed(1) : '-'}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
