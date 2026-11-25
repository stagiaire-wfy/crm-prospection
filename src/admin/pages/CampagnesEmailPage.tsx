// @ts-nocheck -- code importé de Crm-wfy, typage à nettoyer progressivement
import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { Layout } from '../components/layout/Layout';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { Plus, Send, Eye, X, CheckSquare, Trash2 } from 'lucide-react';

interface EmailTemplate {
  id: string;
  nom: string;
  sujet: string;
  contenu_html: string;
}

interface Client {
  id: string;
  nom: string;
  prenom: string;
  email: string;
  telephone: string | null;
  adresse: string | null;
  ville: string | null;
  code_postal: string | null;
  entreprise: string | null;
}

interface EmailCampaign {
  id: string;
  nom: string;
  template_id: string;
  statut: string;
  nombre_destinataires: number;
  nombre_envoyes: number;
  nombre_erreurs: number;
  date_envoi: string | null;
  created_at: string;
  email_templates?: EmailTemplate;
}

const STATUT_COLORS: Record<string, 'blue' | 'green' | 'red' | 'gray'> = {
  brouillon: 'gray',
  en_cours: 'blue',
  terminee: 'green',
  annulee: 'red',
};

export const CampagnesEmailPage: React.FC = () => {
  const { user } = useAuth();
  const [campaigns, setCampaigns] = useState<EmailCampaign[]>([]);
  const [templates, setTemplates] = useState<EmailTemplate[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [selectedClients, setSelectedClients] = useState<string[]>([]);
  const [previewData, setPreviewData] = useState<{ template: EmailTemplate; client: Client } | null>(null);
  const [formData, setFormData] = useState({
    nom: '',
    template_id: '',
  });

  useEffect(() => {
    loadData();
  }, []);

  const handleDelete = async (campaign: EmailCampaign) => {
    const sent = campaign.nombre_envoyes > 0;
    const msg = `Supprimer la campagne « ${campaign.nom} » ?\n\n${sent ? `Les ${campaign.nombre_envoyes} email(s) déjà envoyés ne peuvent pas être rappelés ; seul leur suivi sera supprimé.\n\n` : ''}Cette action est définitive. Le modèle d'email n'est pas supprimé.`;
    if (!confirm(msg)) return;
    const { error } = await supabase.from('email_campaigns').delete().eq('id', campaign.id);
    if (error) { alert(`Suppression impossible : ${error.message}`); return; }
    setCampaigns(current => current.filter(c => c.id !== campaign.id));
  };

  const loadData = async () => {
    try {
      const [campaignsRes, templatesRes, clientsRes] = await Promise.all([
        supabase
          .from('email_campaigns')
          .select('*, email_templates(id, nom, sujet, contenu_html)')
          .order('created_at', { ascending: false }),
        supabase
          .from('email_templates')
          .select('*')
          .order('nom'),
        supabase
          .from('clients')
          .select('*')
          .order('nom'),
      ]);

      if (campaignsRes.error) throw campaignsRes.error;
      if (templatesRes.error) throw templatesRes.error;
      if (clientsRes.error) throw clientsRes.error;

      setCampaigns(campaignsRes.data || []);
      setTemplates(templatesRes.data || []);
      setClients(clientsRes.data || []);
    } catch (error) {
      console.error('Error:', error);
    } finally {
      setLoading(false);
    }
  };

  const toggleClient = (clientId: string) => {
    setSelectedClients(prev =>
      prev.includes(clientId)
        ? prev.filter(id => id !== clientId)
        : [...prev, clientId]
    );
  };

  const toggleAll = () => {
    if (selectedClients.length === clients.length) {
      setSelectedClients([]);
    } else {
      setSelectedClients(clients.map(c => c.id));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id || selectedClients.length === 0) {
      alert('Veuillez sélectionner au moins un destinataire');
      return;
    }

    try {
      const { data: campaign, error: campaignError } = await supabase
        .from('email_campaigns')
        .insert([{
          nom: formData.nom,
          template_id: formData.template_id,
          nombre_destinataires: selectedClients.length,
          created_by_user_id: user.id,
        }])
        .select()
        .single();

      if (campaignError) throw campaignError;

      const recipients = selectedClients.map(clientId => ({
        campaign_id: campaign.id,
        client_id: clientId,
      }));

      const { error: recipientsError } = await supabase
        .from('email_campaign_recipients')
        .insert(recipients);

      if (recipientsError) throw recipientsError;

      handleCancel();
      loadData();
      alert('Campagne créée avec succès ! Vous pourrez la lancer depuis la liste des campagnes.');
    } catch (error) {
      console.error('Error:', error);
      alert('Erreur lors de la création de la campagne');
    }
  };

  const handleCancel = () => {
    setShowForm(false);
    setSelectedClients([]);
    setFormData({
      nom: '',
      template_id: '',
    });
  };

  const handlePreview = () => {
    const template = templates.find(t => t.id === formData.template_id);
    const client = clients.find(c => selectedClients.includes(c.id));

    if (template && client) {
      setPreviewData({ template, client });
    }
  };

  const replaceVariables = (html: string, client: Client): string => {
    return html
      .replace(/{{nom}}/g, client.nom || '')
      .replace(/{{prenom}}/g, client.prenom || '')
      .replace(/{{email}}/g, client.email || '')
      .replace(/{{telephone}}/g, client.telephone || '')
      .replace(/{{adresse}}/g, client.adresse || '')
      .replace(/{{ville}}/g, client.ville || '')
      .replace(/{{code_postal}}/g, client.code_postal || '')
      .replace(/{{entreprise}}/g, client.entreprise || '');
  };

  const handleLaunch = async (campaignId: string) => {
    if (!confirm('Êtes-vous sûr de vouloir lancer cette campagne ? Les emails seront envoyés immédiatement.')) {
      return;
    }

    alert('La fonctionnalité d\'envoi d\'emails sera activée après configuration de votre service d\'emailing (Gmail, SendGrid, etc.)');
  };

  if (loading) {
    return (
      <Layout>
        <div className="text-center py-8">Chargement...</div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Campagnes d'Emailing</h1>
            <p className="mt-1 text-sm text-slate-500">Créez et gérez vos campagnes d'emailing</p>
          </div>
          {!showForm && (
            <Button onClick={() => setShowForm(true)} disabled={templates.length === 0}>
              <Plus className="h-4 w-4 mr-2" />
              Nouvelle Campagne
            </Button>
          )}
        </div>

        {templates.length === 0 && (
          <Card className="shadow-sm bg-yellow-50 border-yellow-200">
            <CardContent className="py-6 text-center">
              <p className="text-yellow-800">
                Vous devez d'abord créer un template d'email avant de pouvoir créer une campagne.
              </p>
            </CardContent>
          </Card>
        )}

        {showForm && (
          <Card className="shadow-sm">
            <CardHeader className="bg-slate-50">
              <CardTitle>Nouvelle campagne d'emailing</CardTitle>
            </CardHeader>
            <CardContent className="pt-6">
              <form onSubmit={handleSubmit} className="space-y-6">
                <Input
                  label="Nom de la campagne *"
                  value={formData.nom}
                  onChange={(e) => setFormData({ ...formData, nom: e.target.value })}
                  placeholder="Ex: Campagne promotionnelle Janvier 2024"
                  required
                />

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Template d'email *
                  </label>
                  <select
                    value={formData.template_id}
                    onChange={(e) => setFormData({ ...formData, template_id: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                    required
                  >
                    <option value="">Sélectionner un template</option>
                    {templates.map(template => (
                      <option key={template.id} value={template.id}>
                        {template.nom}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="flex justify-between items-center mb-3">
                    <label className="block text-sm font-medium text-gray-700">
                      Destinataires ({selectedClients.length} sélectionné{selectedClients.length > 1 ? 's' : ''})
                    </label>
                    <Button type="button" size="sm" variant="secondary" onClick={toggleAll}>
                      <CheckSquare className="h-3 w-3 mr-1" />
                      {selectedClients.length === clients.length ? 'Tout désélectionner' : 'Tout sélectionner'}
                    </Button>
                  </div>
                  <div className="border border-gray-300 rounded-xl max-h-96 overflow-y-auto">
                    {clients.length === 0 ? (
                      <p className="text-center text-gray-500 py-8">Aucun client disponible</p>
                    ) : (
                      <div className="divide-y">
                        {clients.map(client => (
                          <label
                            key={client.id}
                            className="flex items-center p-3 hover:bg-gray-50 cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={selectedClients.includes(client.id)}
                              onChange={() => toggleClient(client.id)}
                              className="h-4 w-4 text-blue-600 rounded focus:ring-blue-500"
                            />
                            <div className="ml-3 flex-1">
                              <p className="text-sm font-medium text-gray-900">
                                {client.prenom} {client.nom}
                              </p>
                              <p className="text-xs text-gray-500">{client.email}</p>
                            </div>
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex justify-between items-center">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={handlePreview}
                    disabled={!formData.template_id || selectedClients.length === 0}
                  >
                    <Eye className="h-4 w-4 mr-2" />
                    Prévisualiser
                  </Button>
                  <div className="flex space-x-3">
                    <Button type="button" variant="secondary" onClick={handleCancel}>
                      Annuler
                    </Button>
                    <Button type="submit" disabled={selectedClients.length === 0}>
                      Créer la campagne
                    </Button>
                  </div>
                </div>
              </form>
            </CardContent>
          </Card>
        )}

        {previewData && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-lg w-full max-w-4xl max-h-[90vh] flex flex-col">
              <div className="flex justify-between items-center p-4 border-b">
                <div>
                  <h3 className="text-lg font-semibold">Aperçu de l'email</h3>
                  <p className="text-sm text-gray-600">
                    Destinataire exemple: {previewData.client.prenom} {previewData.client.nom}
                  </p>
                </div>
                <button onClick={() => setPreviewData(null)} className="p-2 hover:bg-gray-100 rounded">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="flex-1 overflow-auto p-6">
                <div className="mb-4 p-3 bg-gray-50 rounded">
                  <p className="text-sm font-medium text-gray-700">
                    Sujet: {replaceVariables(previewData.template.sujet, previewData.client)}
                  </p>
                </div>
                <div dangerouslySetInnerHTML={{
                  __html: replaceVariables(previewData.template.contenu_html, previewData.client)
                }} />
              </div>
            </div>
          </div>
        )}

        <div className="grid gap-4">
          {campaigns.length === 0 ? (
            <Card className="shadow-sm">
              <CardContent className="py-12 text-center text-gray-500">
                Aucune campagne d'emailing créée
              </CardContent>
            </Card>
          ) : (
            campaigns.map((campaign) => (
              <Card key={campaign.id} className="shadow-sm hover:shadow-sm transition-shadow">
                <CardContent className="p-6">
                  <div className="flex justify-between items-start">
                    <div className="flex-1">
                      <div className="flex items-center gap-3">
                        <h3 className="text-xl font-semibold text-gray-900">{campaign.nom}</h3>
                        <Badge variant={STATUT_COLORS[campaign.statut] || 'gray'}>
                          {campaign.statut}
                        </Badge>
                      </div>
                      <p className="text-sm text-gray-600 mt-1">
                        Template: {campaign.email_templates?.nom || 'N/A'}
                      </p>
                      <div className="mt-3 grid grid-cols-3 gap-4 text-sm">
                        <div>
                          <p className="text-gray-500">Destinataires</p>
                          <p className="font-semibold text-lg">{campaign.nombre_destinataires}</p>
                        </div>
                        <div>
                          <p className="text-gray-500">Envoyés</p>
                          <p className="font-semibold text-lg text-green-600">{campaign.nombre_envoyes}</p>
                        </div>
                        <div>
                          <p className="text-gray-500">Erreurs</p>
                          <p className="font-semibold text-lg text-red-600">{campaign.nombre_erreurs}</p>
                        </div>
                      </div>
                      <p className="text-xs text-gray-500 mt-3">
                        Créée le {new Date(campaign.created_at).toLocaleDateString('fr-FR')}
                        {campaign.date_envoi && ` • Envoyée le ${new Date(campaign.date_envoi).toLocaleDateString('fr-FR')}`}
                      </p>
                    </div>
                    {campaign.statut === 'brouillon' && (
                      <Button
                        size="sm"
                        onClick={() => handleLaunch(campaign.id)}
                      >
                        <Send className="h-3 w-3 mr-1" />
                        Lancer
                      </Button>
                    )}
                    <button onClick={() => handleDelete(campaign)} aria-label={`Supprimer la campagne ${campaign.nom}`} title="Supprimer la campagne" className="ml-2 rounded-lg p-2 text-slate-300 hover:bg-red-50 hover:text-red-600">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      </div>
    </Layout>
  );
};
