// @ts-nocheck -- code importé de Crm-wfy, typage à nettoyer progressivement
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
import { Receipt, Plus, X, Pencil, Trash2 } from 'lucide-react';
import { formatDate } from '../utils/format';

interface Facture {
  id: string;
  numero: string;
  date_emission: string;
  date_echeance: string;
  statut: string;
  total_ttc: number;
  total_ht: number;
  tva_pourcent: number;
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

const STATUT_COLORS: Record<string, 'blue' | 'green' | 'red' | 'gray'> = {
  brouillon: 'gray',
  envoyee: 'blue',
  payee: 'green',
  en_retard: 'red',
  annulee: 'gray',
};

const STATUT_LABELS: Record<string, string> = {
  brouillon: 'Brouillon',
  envoyee: 'Envoyée',
  payee: 'Payée',
  en_retard: 'En retard',
  annulee: 'Annulée',
};

const emptyForm = {
  client_id: '',
  numero: '',
  date_emission: new Date().toISOString().split('T')[0],
  date_echeance: '',
  total_ht: '',
  tva_pourcent: '20',
  statut: 'brouillon' as const,
};

export const FacturesPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [items, setItems] = useState<Facture[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState(emptyForm);

  useEffect(() => {
    loadItems();
    loadClients();
  }, []);

  const loadItems = async () => {
    try {
      const { data, error } = await supabase
        .from('factures')
        .select('*, clients(prenom, nom, entreprise)')
        .order('date_emission', { ascending: false });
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
    setFormData(emptyForm);
    setShowForm(true);
  };

  const openEdit = (item: Facture, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingId(item.id);
    setFormData({
      client_id: item.client_id,
      numero: item.numero,
      date_emission: item.date_emission,
      date_echeance: item.date_echeance,
      total_ht: (item.total_ht / 100).toString(),
      tva_pourcent: item.tva_pourcent.toString(),
      statut: item.statut as any,
    });
    setShowForm(true);
  };

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm('Supprimer cette facture ?')) return;
    const { error } = await supabase.from('factures').delete().eq('id', id);
    if (!error) loadItems();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) return;

    const totalHt = Math.round(parseFloat(formData.total_ht) * 100);
    const tva = parseFloat(formData.tva_pourcent);
    const totalTtc = Math.round(totalHt * (1 + tva / 100));

    const payload = {
      client_id: formData.client_id,
      numero: formData.numero,
      date_emission: formData.date_emission,
      date_echeance: formData.date_echeance,
      total_ht: totalHt,
      tva_pourcent: tva,
      total_ttc: totalTtc,
      statut: formData.statut,
      created_by_user_id: user.id,
    };

    try {
      if (editingId) {
        const { error } = await supabase.from('factures').update(payload).eq('id', editingId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('factures').insert([payload]);
        if (error) throw error;
      }
      setShowForm(false);
      setEditingId(null);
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
    setFormData(emptyForm);
  };

  if (loading) {
    return <div className="flex items-center justify-center h-64 text-gray-500">Chargement...</div>;
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <PageHeader
        title={<span className="inline-flex items-center gap-2">Factures<InfoTip text="Demande de paiement émise pour un client. Une facture qui dépasse sa date d'échéance sans être payée passe en retard et remonte sur le tableau de bord." /></span>}
        subtitle={<>Gérez toutes vos factures</>}
        actions={!showForm ? (
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4 mr-2" />
            Nouvelle facture
          </Button>
        ) : undefined}
      />

      {showForm && (
        <Card>
          <CardHeader className="bg-white">
            <div className="flex justify-between items-center">
              <CardTitle>{editingId ? 'Modifier la facture' : 'Nouvelle facture'}</CardTitle>
              <button onClick={cancel} className="text-gray-400 hover:text-gray-600">
                <X className="h-5 w-5" />
              </button>
            </div>
          </CardHeader>
          <CardContent className="pt-6">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
                  label="Numéro de facture *"
                  value={formData.numero}
                  onChange={(e) => setFormData({ ...formData, numero: e.target.value })}
                  placeholder="FAC-2026-001"
                  required
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Input
                  label="Date d'émission *"
                  type="date"
                  value={formData.date_emission}
                  onChange={(e) => setFormData({ ...formData, date_emission: e.target.value })}
                  required
                />
                <Input
                  label="Date d'échéance *"
                  type="date"
                  value={formData.date_echeance}
                  onChange={(e) => setFormData({ ...formData, date_echeance: e.target.value })}
                  required
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Input
                  label="Montant HT (€) *"
                  type="number"
                  step="0.01"
                  value={formData.total_ht}
                  onChange={(e) => setFormData({ ...formData, total_ht: e.target.value })}
                  required
                />
                <Input
                  label="TVA (%)"
                  type="number"
                  step="0.01"
                  value={formData.tva_pourcent}
                  onChange={(e) => setFormData({ ...formData, tva_pourcent: e.target.value })}
                />
              </div>

              <div>
                <label className="block text-[13px] font-medium text-slate-700 mb-1">Statut</label>
                <select
                  value={formData.statut}
                  onChange={(e) => setFormData({ ...formData, statut: e.target.value as any })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-200"
                >
                  <option value="brouillon">Brouillon</option>
                  <option value="envoyee">Envoyée</option>
                  <option value="payee">Payée</option>
                  <option value="en_retard">En retard</option>
                  <option value="annulee">Annulée</option>
                </select>
              </div>

              {formData.total_ht && (
                <div className="bg-blue-50 p-4 rounded-lg">
                  <p className="text-sm text-gray-600">Montant TTC estimé :</p>
                  <p className="text-2xl font-semibold text-blue-700">
                    {(parseFloat(formData.total_ht) * (1 + parseFloat(formData.tva_pourcent) / 100)).toFixed(2)} €
                  </p>
                </div>
              )}

              <div className="flex justify-end space-x-3">
                <Button type="button" variant="secondary" onClick={cancel}>Annuler</Button>
                <Button type="submit">{editingId ? 'Mettre à jour' : 'Créer la facture'}</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="p-0">
          {items.length === 0 ? (
            <div className="py-12 text-center text-gray-500">Aucune facture</div>
          ) : (
            <Table>
              <thead>
                <tr>
                  <th>Numéro</th>
                  <th>Client</th>
                  <th>Date émission</th>
                  <th>Échéance</th>
                  <th>Montant TTC</th>
                  <th>Statut</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id} onClick={() => navigate(`/clients/${item.client_id}`)} className="cursor-pointer hover:bg-gray-50">
                    <td className="font-medium">
                      <div className="flex items-center gap-2">
                        <Receipt className="h-4 w-4 text-blue-600 shrink-0" />
                        {item.numero}
                      </div>
                    </td>
                    <td>
                      <div className="font-medium">{item.clients.prenom} {item.clients.nom}</div>
                      {item.clients.entreprise && <div className="text-xs text-gray-500">{item.clients.entreprise}</div>}
                    </td>
                    <td>{formatDate(item.date_emission)}</td>
                    <td>{formatDate(item.date_echeance)}</td>
                    <td className="font-semibold text-blue-700">{(item.total_ttc / 100).toFixed(2)} €</td>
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
