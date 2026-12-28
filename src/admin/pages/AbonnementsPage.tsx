// @ts-nocheck -- code importé de Crm-wfy, typage à nettoyer progressivement
import { EntityFilter } from '../components/EntityFilter';
import { ENTITIES, type Entity, type Scope } from '../lib/finance';
import PageHeader from '../../ui/PageHeader';
import InfoTip from '../../ui/InfoTip';
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Table } from '../components/ui/Table';
import { CreditCard, Plus, X, Pencil, Trash2 } from 'lucide-react';
import { formatDate } from '../utils/format';

interface Abonnement {
  legal_entity: Entity;
  id: string;
  montant_ht: number;
  date_debut: string;
  date_fin: string | null;
  statut: string;
  notes: string | null;
  client_id: string;
  produit_id: string;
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

const STATUT_COLORS: Record<string, 'blue' | 'green' | 'red' | 'gray'> = {
  actif: 'green',
  suspendu: 'gray',
  resilie: 'red',
};

const STATUT_LABELS: Record<string, string> = {
  actif: 'Actif',
  suspendu: 'Suspendu',
  resilie: 'Résilié',
};

const emptyForm = {
  legal_entity: 'digital-ia' as Entity,
  client_id: '',
  montant_ht: '',
  date_debut: new Date().toISOString().split('T')[0],
  date_fin: '',
  statut: 'actif' as const,
  notes: '',
};

export const AbonnementsPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [allItems, setItems] = useState<Abonnement[]>([]);
  const [scope,setScope] = useState<Scope>('all');
  const items = allItems.filter(x => scope === 'all' || x.legal_entity === scope);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingProduitId, setEditingProduitId] = useState<string | null>(null);
  const [formData, setFormData] = useState(emptyForm);

  useEffect(() => {
    loadItems();
    loadClients();
  }, []);

  const loadItems = async () => {
    try {
      const { data, error } = await supabase
        .from('abonnements')
        .select('*, clients(prenom, nom, entreprise)')
        .order('date_debut', { ascending: false });
      if (error) throw error;
      setItems(data || []);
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

  const openCreate = () => {
    setEditingId(null);
    setEditingProduitId(null);
    setFormData(emptyForm);
    setShowForm(true);
  };

  const openEdit = (item: Abonnement, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingId(item.id);
    setEditingProduitId(item.produit_id);
    setFormData({
      legal_entity: item.legal_entity,
      client_id: item.client_id,
      montant_ht: (item.montant_ht / 100).toString(),
      date_debut: item.date_debut,
      date_fin: item.date_fin || '',
      statut: item.statut as any,
      notes: item.notes || '',
    });
    setShowForm(true);
  };

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm('Supprimer cet abonnement ?')) return;
    const { error } = await supabase.from('abonnements').delete().eq('id', id);
    if (!error) loadItems();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) return;

    const montantHt = Math.round(parseFloat(formData.montant_ht) * 100);

    try {
      if (editingId) {
        const { error } = await supabase.from('abonnements').update({
          legal_entity: formData.legal_entity,
        client_id: formData.client_id,
          montant_ht: montantHt,
          date_debut: formData.date_debut,
          date_fin: formData.date_fin || null,
          statut: formData.statut,
          notes: formData.notes || null,
        }).eq('id', editingId);
        if (error) throw error;
      } else {
        // Get or create a produit
        const { data: produit } = await supabase
          .from('produits')
          .select('id')
          .limit(1)
          .maybeSingle();

        let produitId = produit?.id;

        if (!produitId) {
          const { data: newProduit, error: createError } = await supabase
            .from('produits')
            .insert([{ nom: 'Abonnement Standard', type: 'abonnement', prix_ht: montantHt }])
            .select()
            .single();
          if (createError) throw createError;
          produitId = newProduit.id;
        }

        const { error } = await supabase.from('abonnements').insert([{
          legal_entity: formData.legal_entity,
        client_id: formData.client_id,
          produit_id: produitId,
          montant_ht: montantHt,
          date_debut: formData.date_debut,
          date_fin: formData.date_fin || null,
          statut: formData.statut,
          notes: formData.notes || null,
        }]);
        if (error) throw error;
      }

      setShowForm(false);
      setEditingId(null);
      setEditingProduitId(null);
      setFormData(emptyForm);
      loadItems();
    } catch (error) {
      console.error('Error:', error);
      alert('Erreur lors de la sauvegarde');
    }
  };

  const cancel = () => {
    setShowForm(false);
    setEditingId(null);
    setEditingProduitId(null);
    setFormData(emptyForm);
  };

  if (loading) {
    return <div className="flex items-center justify-center h-64 text-gray-500">Chargement...</div>;
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <EntityFilter value={scope} onChange={setScope} />
      <PageHeader
        title={<span className="inline-flex items-center gap-2">Abonnements<InfoTip text="Prestations facturées chaque mois (SEO, maintenance…). Le total des abonnements actifs forme votre revenu récurrent mensuel affiché sur le tableau de bord." /></span>}
        subtitle={<>Gérez tous les abonnements clients</>}
        actions={!showForm ? (
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4 mr-2" />
            Nouvel abonnement
          </Button>
        ) : undefined}
      />

      {showForm && (
        <Card>
          <CardHeader className="bg-white">
            <div className="flex justify-between items-center">
              <CardTitle>{editingId ? 'Modifier l\'abonnement' : 'Nouvel abonnement'}</CardTitle>
              <button onClick={cancel} className="text-gray-400 hover:text-gray-600">
                <X className="h-5 w-5" />
              </button>
            </div>
          </CardHeader>
          <CardContent className="pt-6">
            <form onSubmit={handleSubmit} className="space-y-4">
              <EntityFilter all={false} value={formData.legal_entity} onChange={legal_entity => setFormData({...formData,legal_entity})} />
              <div>
                <label className="block text-[13px] font-medium text-slate-700 mb-1">Client *</label>
                <select
                  value={formData.client_id}
                  onChange={(e) => setFormData({ ...formData, client_id: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-200"
                  required
                >
                  <option value="">Sélectionner un client</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.prenom} {c.nom}{c.entreprise ? ` (${c.entreprise})` : ''}
                    </option>
                  ))}
                </select>
              </div>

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
                <label className="block text-[13px] font-medium text-slate-700 mb-1">Statut</label>
                <select
                  value={formData.statut}
                  onChange={(e) => setFormData({ ...formData, statut: e.target.value as any })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-200"
                >
                  <option value="actif">Actif</option>
                  <option value="suspendu">Suspendu</option>
                  <option value="resilie">Résilié</option>
                </select>
              </div>

              <div>
                <label className="block text-[13px] font-medium text-slate-700 mb-1">Notes (optionnel)</label>
                <textarea
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  rows={3}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-200"
                  placeholder="Détails sur l'abonnement..."
                />
              </div>

              <div className="flex justify-end space-x-3">
                <Button type="button" variant="secondary" onClick={cancel}>Annuler</Button>
                <Button type="submit">{editingId ? 'Mettre à jour' : 'Créer l\'abonnement'}</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="p-0">
          {items.length === 0 ? (
            <div className="py-12 text-center text-gray-500">Aucun abonnement</div>
          ) : (
            <Table>
              <thead>
                <tr>
                  <th>Client</th>
                  <th>Date début</th>
                  <th>Date fin</th>
                  <th>Montant HT</th>
                  <th>Statut</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id} onClick={() => navigate(`/clients/${item.client_id}`)} className="cursor-pointer hover:bg-gray-50">
                    <td>
                      <div className="flex items-center gap-2">
                        <CreditCard className="h-4 w-4 text-blue-600 shrink-0" />
                        <div>
                          <div className="font-medium">{item.clients.prenom} {item.clients.nom}</div>
                          <div className="text-xs text-gray-500">{item.clients.entreprise && `${item.clients.entreprise} · `}{ENTITIES[item.legal_entity]}</div>
                        </div>
                      </div>
                    </td>
                    <td>{formatDate(item.date_debut)}</td>
                    <td>{item.date_fin ? formatDate(item.date_fin) : '-'}</td>
                    <td className="font-semibold text-blue-700">{(item.montant_ht / 100).toFixed(2)} € HT/mois</td>
                    <td>
                      <Badge variant={STATUT_COLORS[item.statut] || 'gray'}>
                        {STATUT_LABELS[item.statut] || item.statut}
                      </Badge>
                    </td>
                    <td>
                      <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                        <button
                          onClick={(e) => openEdit(item, e)}
                          className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors"
                          title="Modifier"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          onClick={(e) => handleDelete(item.id, e)}
                          className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                          title="Supprimer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
