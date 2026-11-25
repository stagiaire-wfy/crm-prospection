// @ts-nocheck -- code importé de Crm-wfy, typage à nettoyer progressivement
import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { Card, CardHeader, CardTitle, CardContent } from './ui/Card';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { Badge } from './ui/Badge';
import { CreditCard, Plus, X } from 'lucide-react';
import { formatDate } from '../utils/format';

interface Abonnement {
  id: string;
  montant_ht: number;
  date_debut: string;
  date_fin: string | null;
  statut: string;
  notes: string | null;
  produit_id: string;
}

const STATUT_COLORS: Record<string, 'blue' | 'green' | 'red' | 'gray'> = {
  actif: 'green',
  suspendu: 'gray',
  resilie: 'red',
};

export const AbonnementsTab: React.FC<{ clientId: string }> = ({ clientId }) => {
  const { user } = useAuth();
  const [items, setItems] = useState<Abonnement[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState({
    montant_ht: '',
    date_debut: new Date().toISOString().split('T')[0],
    date_fin: '',
    statut: 'actif' as const,
    notes: '',
  });

  useEffect(() => {
    loadItems();
  }, [clientId]);

  const loadItems = async () => {
    try {
      const { data, error } = await supabase
        .from('abonnements')
        .select('*')
        .eq('client_id', clientId)
        .order('date_debut', { ascending: false });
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
      const montantHt = parseFloat(formData.montant_ht) * 100;

      const { data: produit, error: produitError } = await supabase
        .from('produits')
        .select('id')
        .limit(1)
        .maybeSingle();

      if (produitError && produitError.code !== 'PGRST116') {
        throw produitError;
      }

      let produitId = produit?.id;

      if (!produitId) {
        const { data: newProduit, error: createError } = await supabase
          .from('produits')
          .insert([{
            nom: 'Abonnement Standard',
            type: 'abonnement',
            prix_ht: montantHt,
          }])
          .select()
          .single();

        if (createError) throw createError;
        produitId = newProduit.id;
      }

      const { error } = await supabase
        .from('abonnements')
        .insert([{
          client_id: clientId,
          produit_id: produitId,
          montant_ht: montantHt,
          date_debut: formData.date_debut,
          date_fin: formData.date_fin || null,
          statut: formData.statut,
          notes: formData.notes || null,
        }]);

      if (error) throw error;
      setShowForm(false);
      setFormData({
        montant_ht: '',
        date_debut: new Date().toISOString().split('T')[0],
        date_fin: '',
        statut: 'actif',
        notes: '',
      });
      loadItems();
    } catch (error) {
      console.error('Error:', error);
      alert('Erreur lors de la création de l\'abonnement');
    }
  };

  if (loading) return <div className="text-center py-8">Chargement...</div>;

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        {!showForm ? (
          <Button size="sm" onClick={() => setShowForm(true)}>
            <Plus className="h-4 w-4 mr-2" />
            Nouvel abonnement
          </Button>
        ) : (
          <Button size="sm" variant="secondary" onClick={() => setShowForm(false)}>
            <X className="h-4 w-4 mr-2" />
            Annuler
          </Button>
        )}
      </div>

      {showForm && (
        <Card className="shadow-sm">
          <CardHeader className="bg-slate-50">
            <CardTitle>Nouvel abonnement</CardTitle>
          </CardHeader>
          <CardContent className="pt-6">
            <form onSubmit={handleSubmit} className="space-y-4">
              <Input
                label="Montant HT mensuel (€) *"
                type="number"
                step="0.01"
                value={formData.montant_ht}
                onChange={(e) => setFormData({ ...formData, montant_ht: e.target.value })}
                required
              />

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Input
                  label="Date de début *"
                  type="date"
                  value={formData.date_debut}
                  onChange={(e) => setFormData({ ...formData, date_debut: e.target.value })}
                  required
                />
                <Input
                  label="Date de fin (optionnel)"
                  type="date"
                  value={formData.date_fin}
                  onChange={(e) => setFormData({ ...formData, date_fin: e.target.value })}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Statut</label>
                <select
                  value={formData.statut}
                  onChange={(e) => setFormData({ ...formData, statut: e.target.value as any })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="actif">Actif</option>
                  <option value="suspendu">Suspendu</option>
                  <option value="resilie">Résilié</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Notes (optionnel)</label>
                <textarea
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  rows={3}
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder="Détails sur l'abonnement..."
                />
              </div>

              <div className="flex justify-end space-x-3">
                <Button type="button" variant="secondary" onClick={() => setShowForm(false)}>
                  Annuler
                </Button>
                <Button type="submit">Créer l'abonnement</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4">
        {items.length === 0 ? (
          <Card className="shadow-sm">
            <CardContent className="py-12 text-center text-gray-500">
              Aucun abonnement
            </CardContent>
          </Card>
        ) : (
          items.map((item) => (
            <Card key={item.id} className="shadow-sm hover:shadow-sm transition-shadow">
              <CardContent className="p-6">
                <div className="flex justify-between items-start">
                  <div className="flex items-start space-x-3">
                    <CreditCard className="h-6 w-6 text-indigo-600 mt-1" />
                    <div>
                      <h3 className="text-lg font-semibold">Abonnement</h3>
                      <p className="text-sm text-gray-500">Début: {formatDate(item.date_debut)}</p>
                      {item.date_fin && (
                        <p className="text-sm text-gray-500">Fin: {formatDate(item.date_fin)}</p>
                      )}
                      <p className="text-lg font-semibold text-indigo-600 mt-2">{(item.montant_ht / 100).toFixed(2)} € HT/mois</p>
                      {item.notes && <p className="text-sm text-gray-600 mt-2">{item.notes}</p>}
                    </div>
                  </div>
                  <Badge variant={STATUT_COLORS[item.statut] || 'gray'}>
                    {item.statut}
                  </Badge>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
};
