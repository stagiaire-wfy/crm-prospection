// @ts-nocheck -- code importé de Crm-wfy, typage à nettoyer progressivement
import { formatPrenom, formatNom } from '../utils/format';
import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { ArrowLeft, Save } from 'lucide-react';
import type { Database } from '../lib/database.types';

type Client = Database['public']['Tables']['clients']['Row'];
type ClientInsert = Database['public']['Tables']['clients']['Insert'];

export const ClientFormPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const isEditing = Boolean(id);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [formData, setFormData] = useState<Partial<ClientInsert>>({
    prenom: '',
    nom: '',
    entreprise: '',
    email: '',
    telephone: '',
    adresse: '',
    code_postal: '',
    ville: '',
    pays: 'France',
    siret: '',
    url_site: '',
    statut: 'prospect',
    notes_internes: '',
  });

  useEffect(() => {
    if (isEditing) {
      loadClient();
    }
  }, [id]);

  const loadClient = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('clients')
        .select('*')
        .eq('id', id)
        .single();

      if (error) throw error;
      if (data) {
        setFormData(data);
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const payload = { ...formData, prenom: formatPrenom(formData.prenom), nom: formatNom(formData.nom) };
      if (isEditing) {
        const { error } = await supabase
          .from('clients')
          .update(payload)
          .eq('id', id);

        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('clients')
          .insert([payload as ClientInsert]);

        if (error) throw error;
      }

      navigate('/clients');
    } catch (err: any) {
      setError(err.message || 'Erreur lors de la sauvegarde');
    } finally {
      setLoading(false);
    }
  };

  if (loading && isEditing) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">Chargement...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center space-x-4">
        <Button variant="ghost" onClick={() => navigate('/clients')} size="sm">
          <ArrowLeft className="h-4 w-4 mr-2" />
          Retour
        </Button>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            {isEditing ? 'Modifier le client' : 'Nouveau client'}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {isEditing ? 'Modifiez les informations du client' : 'Créez un nouveau client ou prospect'}
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="space-y-6">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded-xl">
              {error}
            </div>
          )}

          <Card className="shadow-sm">
            <CardHeader className="bg-slate-50">
              <CardTitle>Informations personnelles</CardTitle>
            </CardHeader>
            <CardContent className="pt-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <Input
                  label="Prénom *"
                  name="prenom"
                  value={formData.prenom}
                  onChange={handleChange}
                  onBlur={() => setFormData(d => ({ ...d, prenom: formatPrenom(d.prenom) }))}
                  required
                  placeholder="Jean"
                />
                <Input
                  label="Nom *"
                  name="nom"
                  value={formData.nom}
                  onChange={handleChange}
                  onBlur={() => setFormData(d => ({ ...d, nom: formatNom(d.nom) }))}
                  required
                  placeholder="Dupont"
                />
                <Input
                  label="Email *"
                  name="email"
                  type="email"
                  value={formData.email}
                  onChange={handleChange}
                  required
                  placeholder="jean.dupont@exemple.com"
                />
                <Input
                  label="Téléphone"
                  name="telephone"
                  type="tel"
                  value={formData.telephone || ''}
                  onChange={handleChange}
                  placeholder="06 12 34 56 78"
                />
              </div>
            </CardContent>
          </Card>

          <Card className="shadow-sm">
            <CardHeader className="bg-slate-50">
              <CardTitle>Entreprise</CardTitle>
            </CardHeader>
            <CardContent className="pt-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <Input
                  label="Nom de l'entreprise"
                  name="entreprise"
                  value={formData.entreprise || ''}
                  onChange={handleChange}
                  placeholder="SARL Exemple"
                />
                <Input
                  label="SIRET"
                  name="siret"
                  value={formData.siret || ''}
                  onChange={handleChange}
                  placeholder="123 456 789 00012"
                />
                <div className="md:col-span-2">
                  <Input
                    label="Site web"
                    name="url_site"
                    type="url"
                    value={formData.url_site || ''}
                    onChange={handleChange}
                    placeholder="https://www.exemple.com"
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="shadow-sm">
            <CardHeader className="bg-slate-50">
              <CardTitle>Adresse</CardTitle>
            </CardHeader>
            <CardContent className="pt-6">
              <div className="grid grid-cols-1 gap-6">
                <Input
                  label="Adresse"
                  name="adresse"
                  value={formData.adresse || ''}
                  onChange={handleChange}
                  placeholder="123 rue de la Paix"
                />
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <Input
                    label="Code postal"
                    name="code_postal"
                    value={formData.code_postal || ''}
                    onChange={handleChange}
                    placeholder="75001"
                  />
                  <Input
                    label="Ville"
                    name="ville"
                    value={formData.ville || ''}
                    onChange={handleChange}
                    placeholder="Paris"
                  />
                  <Input
                    label="Pays"
                    name="pays"
                    value={formData.pays || 'France'}
                    onChange={handleChange}
                    placeholder="France"
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="shadow-sm">
            <CardHeader className="bg-slate-50">
              <CardTitle>Statut et notes</CardTitle>
            </CardHeader>
            <CardContent className="pt-6">
              <div className="space-y-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Statut *
                  </label>
                  <select
                    name="statut"
                    value={formData.statut}
                    onChange={handleChange}
                    required
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                  >
                    <option value="prospect">Prospect</option>
                    <option value="en_negociation">En négociation</option>
                    <option value="client">Client</option>
                    <option value="resilie">Résilié</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Notes internes
                  </label>
                  <textarea
                    name="notes_internes"
                    value={formData.notes_internes || ''}
                    onChange={handleChange}
                    rows={4}
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                    placeholder="Notes internes sur ce client..."
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          <div className="flex items-center justify-end space-x-4">
            <Button
              type="button"
              variant="secondary"
              onClick={() => navigate('/clients')}
            >
              Annuler
            </Button>
            <Button type="submit" disabled={loading}>
              <Save className="h-4 w-4 mr-2" />
              {loading ? 'Enregistrement...' : isEditing ? 'Mettre à jour' : 'Créer le client'}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
};
