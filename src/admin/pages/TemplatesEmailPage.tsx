// @ts-nocheck -- code importé de Crm-wfy, typage à nettoyer progressivement
import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { Layout } from '../components/layout/Layout';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Plus, Edit2, Trash2, Eye, X } from 'lucide-react';

interface EmailTemplate {
  id: string;
  nom: string;
  sujet: string;
  contenu_html: string;
  variables_disponibles: string[];
  created_at: string;
}

export const TemplatesEmailPage: React.FC = () => {
  const { user } = useAuth();
  const [templates, setTemplates] = useState<EmailTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    nom: '',
    sujet: '',
    contenu_html: '',
  });

  const variables = [
    '{{nom}}',
    '{{prenom}}',
    '{{email}}',
    '{{telephone}}',
    '{{adresse}}',
    '{{ville}}',
    '{{code_postal}}',
    '{{entreprise}}'
  ];

  useEffect(() => {
    loadTemplates();
  }, []);

  const loadTemplates = async () => {
    try {
      const { data, error } = await supabase
        .from('email_templates')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      setTemplates(data || []);
    } catch (error) {
      console.error('Error:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = (template: EmailTemplate) => {
    setEditingId(template.id);
    setFormData({
      nom: template.nom,
      sujet: template.sujet,
      contenu_html: template.contenu_html,
    });
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) return;

    try {
      if (editingId) {
        const { error } = await supabase
          .from('email_templates')
          .update({
            nom: formData.nom,
            sujet: formData.sujet,
            contenu_html: formData.contenu_html,
            updated_at: new Date().toISOString(),
          })
          .eq('id', editingId);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('email_templates')
          .insert([{
            nom: formData.nom,
            sujet: formData.sujet,
            contenu_html: formData.contenu_html,
            created_by_user_id: user.id,
          }]);
        if (error) throw error;
      }

      handleCancel();
      loadTemplates();
    } catch (error) {
      console.error('Error:', error);
      alert('Erreur lors de l\'enregistrement du template');
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Êtes-vous sûr de vouloir supprimer ce template ?')) return;

    try {
      const { error } = await supabase
        .from('email_templates')
        .delete()
        .eq('id', id);
      if (error) throw error;
      loadTemplates();
    } catch (error) {
      console.error('Error:', error);
      alert('Erreur lors de la suppression');
    }
  };

  const handleCancel = () => {
    setShowForm(false);
    setEditingId(null);
    setFormData({
      nom: '',
      sujet: '',
      contenu_html: '',
    });
  };

  const insertVariable = (variable: string) => {
    setFormData({
      ...formData,
      contenu_html: formData.contenu_html + variable,
    });
  };

  const getPreviewHtml = (html: string) => {
    return html
      .replace(/{{nom}}/g, 'Dupont')
      .replace(/{{prenom}}/g, 'Jean')
      .replace(/{{email}}/g, 'jean.dupont@example.com')
      .replace(/{{telephone}}/g, '06 12 34 56 78')
      .replace(/{{adresse}}/g, '123 Rue de la Paix')
      .replace(/{{ville}}/g, 'Paris')
      .replace(/{{code_postal}}/g, '75001')
      .replace(/{{entreprise}}/g, 'Entreprise SARL');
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
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Templates d'Email</h1>
            <p className="mt-1 text-sm text-slate-500">Créez et gérez vos templates d'emailing personnalisés</p>
          </div>
          {!showForm && (
            <Button onClick={() => setShowForm(true)}>
              <Plus className="h-4 w-4 mr-2" />
              Nouveau Template
            </Button>
          )}
        </div>

        {showForm && (
          <Card className="shadow-sm">
            <CardHeader className="bg-slate-50">
              <CardTitle>{editingId ? 'Modifier le template' : 'Nouveau template'}</CardTitle>
            </CardHeader>
            <CardContent className="pt-6">
              <form onSubmit={handleSubmit} className="space-y-6">
                <Input
                  label="Nom du template *"
                  value={formData.nom}
                  onChange={(e) => setFormData({ ...formData, nom: e.target.value })}
                  placeholder="Ex: Email de bienvenue"
                  required
                />

                <Input
                  label="Sujet de l'email *"
                  value={formData.sujet}
                  onChange={(e) => setFormData({ ...formData, sujet: e.target.value })}
                  placeholder="Ex: Bienvenue {{prenom}} !"
                  required
                />

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Variables disponibles
                  </label>
                  <div className="flex flex-wrap gap-2 mb-3">
                    {variables.map((variable) => (
                      <button
                        key={variable}
                        type="button"
                        onClick={() => insertVariable(variable)}
                        className="px-3 py-1 bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm rounded-lg transition-colors"
                      >
                        {variable}
                      </button>
                    ))}
                  </div>
                  <p className="text-xs text-gray-500 mb-2">
                    Cliquez sur une variable pour l'insérer dans le contenu
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Contenu HTML *
                  </label>
                  <textarea
                    value={formData.contenu_html}
                    onChange={(e) => setFormData({ ...formData, contenu_html: e.target.value })}
                    rows={15}
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono text-sm"
                    placeholder="<h1>Bonjour {{prenom}},</h1><p>Contenu de votre email...</p>"
                    required
                  />
                </div>

                <div className="flex justify-between items-center">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setPreviewHtml(getPreviewHtml(formData.contenu_html))}
                  >
                    <Eye className="h-4 w-4 mr-2" />
                    Prévisualiser
                  </Button>
                  <div className="flex space-x-3">
                    <Button type="button" variant="secondary" onClick={handleCancel}>
                      Annuler
                    </Button>
                    <Button type="submit">
                      {editingId ? 'Modifier' : 'Créer'}
                    </Button>
                  </div>
                </div>
              </form>
            </CardContent>
          </Card>
        )}

        {previewHtml && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-lg w-full max-w-4xl max-h-[90vh] flex flex-col">
              <div className="flex justify-between items-center p-4 border-b">
                <h3 className="text-lg font-semibold">Aperçu du template</h3>
                <button onClick={() => setPreviewHtml(null)} className="p-2 hover:bg-gray-100 rounded">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="flex-1 overflow-auto p-6">
                <div dangerouslySetInnerHTML={{ __html: previewHtml }} />
              </div>
            </div>
          </div>
        )}

        <div className="grid gap-4">
          {templates.length === 0 ? (
            <Card className="shadow-sm">
              <CardContent className="py-12 text-center text-gray-500">
                Aucun template d'email créé
              </CardContent>
            </Card>
          ) : (
            templates.map((template) => (
              <Card key={template.id} className="shadow-sm hover:shadow-sm transition-shadow">
                <CardContent className="p-6">
                  <div className="flex justify-between items-start">
                    <div className="flex-1">
                      <h3 className="text-xl font-semibold text-gray-900">{template.nom}</h3>
                      <p className="text-sm text-gray-600 mt-1">Sujet: {template.sujet}</p>
                      <p className="text-xs text-gray-500 mt-2">
                        Créé le {new Date(template.created_at).toLocaleDateString('fr-FR')}
                      </p>
                    </div>
                    <div className="flex space-x-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setPreviewHtml(getPreviewHtml(template.contenu_html))}
                      >
                        <Eye className="h-3 w-3" />
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => handleEdit(template)}
                      >
                        <Edit2 className="h-3 w-3" />
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => handleDelete(template.id)}
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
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
