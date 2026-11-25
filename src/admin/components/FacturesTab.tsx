// @ts-nocheck -- code importé de Crm-wfy, typage à nettoyer progressivement
import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { Card, CardHeader, CardTitle, CardContent } from './ui/Card';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { Badge } from './ui/Badge';
import { Receipt, Plus, X, Upload, Download, Mail, Edit2, Eye } from 'lucide-react';
import { formatDate } from '../utils/format';
import { sendDocumentByEmail } from '../services/documents.service';
import { uploadFile, downloadFile, getPublicUrl } from '../services/storage.service';

interface Facture {
  id: string;
  numero: string;
  date_emission: string;
  date_echeance: string;
  statut: string;
  total_ttc: number;
  total_ht: number;
  tva_pourcent: number;
  pdf_path: string | null;
}

const STATUT_COLORS: Record<string, 'blue' | 'green' | 'red' | 'gray'> = {
  brouillon: 'gray',
  envoyee: 'blue',
  payee: 'green',
  en_retard: 'red',
  annulee: 'gray',
};

export const FacturesTab: React.FC<{ clientId: string }> = ({ clientId }) => {
  const { user } = useAuth();
  const [items, setItems] = useState<Facture[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    numero: '',
    date_emission: new Date().toISOString().split('T')[0],
    date_echeance: '',
    total_ht: '',
    tva_pourcent: '20',
    statut: 'brouillon' as const,
  });

  useEffect(() => {
    loadItems();
  }, [clientId]);

  const loadItems = async () => {
    try {
      const { data, error } = await supabase
        .from('factures')
        .select('*')
        .eq('client_id', clientId)
        .order('date_emission', { ascending: false });
      if (error) throw error;
      setItems(data || []);
    } catch (error) {
      console.error('Error:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (file.type === 'application/pdf') {
        setPdfFile(file);
      } else {
        alert('Veuillez sélectionner un fichier PDF');
      }
    }
  };

  const handleEdit = (facture: Facture) => {
    setEditingId(facture.id);
    setFormData({
      numero: facture.numero,
      date_emission: facture.date_emission,
      date_echeance: facture.date_echeance,
      total_ht: (facture.total_ht / 100).toString(),
      tva_pourcent: facture.tva_pourcent.toString(),
      statut: facture.statut as any,
    });
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) return;

    try {
      setUploading(true);
      const totalHt = parseFloat(formData.total_ht) * 100;
      const tva = parseFloat(formData.tva_pourcent);
      const totalTtc = Math.round(totalHt * (1 + tva / 100));

      let pdfPath = null;
      if (pdfFile) {
        const fileName = `facture_${clientId}_${Date.now()}.pdf`;
        pdfPath = await uploadFile(pdfFile, `clients/${clientId}/factures/${fileName}`);
      }

      const factureData = {
        numero: formData.numero,
        date_emission: formData.date_emission,
        date_echeance: formData.date_echeance,
        total_ht: totalHt,
        tva_pourcent: tva,
        total_ttc: totalTtc,
        statut: formData.statut,
        ...(pdfPath && { pdf_path: pdfPath }),
      };

      if (editingId) {
        const { error } = await supabase
          .from('factures')
          .update(factureData)
          .eq('id', editingId);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('factures')
          .insert([{
            ...factureData,
            client_id: clientId,
            created_by_user_id: user.id,
          }]);
        if (error) throw error;
      }

      setShowForm(false);
      setEditingId(null);
      setPdfFile(null);
      setFormData({
        numero: '',
        date_emission: new Date().toISOString().split('T')[0],
        date_echeance: '',
        total_ht: '',
        tva_pourcent: '20',
        statut: 'brouillon',
      });
      loadItems();
    } catch (error) {
      console.error('Error:', error);
      alert(`Erreur lors de ${editingId ? 'la modification' : 'la création'} de la facture`);
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = async (facture: Facture) => {
    if (!facture.pdf_path) return;
    try {
      await downloadFile(facture.pdf_path, `facture_${facture.numero}.pdf`);
    } catch (error) {
      console.error('Error:', error);
      alert('Erreur lors du téléchargement');
    }
  };

  const handlePreview = async (facture: Facture) => {
    if (!facture.pdf_path) return;
    try {
      const url = await getPublicUrl(facture.pdf_path);
      setPreviewUrl(url);
    } catch (error) {
      console.error('Error:', error);
      alert('Erreur lors de l\'aperçu');
    }
  };

  const handleSendEmail = async (facture: Facture) => {
    if (!confirm(`Envoyer la facture ${facture.numero} au client par email ?`)) return;
    try {
      const to = await sendDocumentByEmail({ kind: 'facture', id: facture.id, numero: facture.numero, clientId, pdfPath: facture.pdf_path });
      alert(`Facture envoyée à ${to}.`);
      loadItems();
    } catch (e) { alert(`Envoi impossible : ${e.message}`); }
  };

  const handleCancel = () => {
    setShowForm(false);
    setEditingId(null);
    setPdfFile(null);
    setFormData({
      numero: '',
      date_emission: new Date().toISOString().split('T')[0],
      date_echeance: '',
      total_ht: '',
      tva_pourcent: '20',
      statut: 'brouillon',
    });
  };

  if (loading) return <div className="text-center py-8">Chargement...</div>;

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        {!showForm ? (
          <Button size="sm" onClick={() => setShowForm(true)}>
            <Plus className="h-4 w-4 mr-2" />
            Nouvelle facture
          </Button>
        ) : (
          <Button size="sm" variant="secondary" onClick={handleCancel}>
            <X className="h-4 w-4 mr-2" />
            Annuler
          </Button>
        )}
      </div>

      {showForm && (
        <Card className="shadow-sm">
          <CardHeader className="bg-slate-50">
            <CardTitle>{editingId ? 'Modifier la facture' : 'Nouvelle facture'}</CardTitle>
          </CardHeader>
          <CardContent className="pt-6">
            <form onSubmit={handleSubmit} className="space-y-4">
              <Input
                label="Numéro de facture *"
                value={formData.numero}
                onChange={(e) => setFormData({ ...formData, numero: e.target.value })}
                placeholder="FAC-2024-001"
                required
              />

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
                <label className="block text-sm font-medium text-gray-700 mb-1">Statut</label>
                <select
                  value={formData.statut}
                  onChange={(e) => setFormData({ ...formData, statut: e.target.value as any })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="brouillon">Brouillon</option>
                  <option value="envoyee">Envoyée</option>
                  <option value="payee">Payée</option>
                  <option value="en_retard">En retard</option>
                  <option value="annulee">Annulée</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  <Upload className="h-4 w-4 inline mr-2" />
                  Fichier PDF {editingId ? '(nouveau fichier optionnel)' : '(optionnel)'}
                </label>
                <input
                  type="file"
                  accept=".pdf"
                  onChange={handleFileChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                {pdfFile && (
                  <p className="text-sm text-green-600 mt-1">✓ {pdfFile.name}</p>
                )}
              </div>

              {formData.total_ht && (
                <div className="bg-gray-50 p-4 rounded-lg">
                  <p className="text-sm text-gray-600">Montant TTC estimé:</p>
                  <p className="text-2xl font-semibold text-indigo-600">
                    {(parseFloat(formData.total_ht) * (1 + parseFloat(formData.tva_pourcent) / 100)).toFixed(2)} €
                  </p>
                </div>
              )}

              <div className="flex justify-end space-x-3">
                <Button type="button" variant="secondary" onClick={handleCancel}>
                  Annuler
                </Button>
                <Button type="submit" disabled={uploading}>
                  {uploading ? 'Enregistrement...' : editingId ? 'Modifier la facture' : 'Créer la facture'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {previewUrl && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg w-full max-w-6xl h-[90vh] flex flex-col">
            <div className="flex justify-between items-center p-4 border-b">
              <h3 className="text-lg font-semibold">Aperçu de la facture</h3>
              <button onClick={() => setPreviewUrl(null)} className="p-2 hover:bg-gray-100 rounded">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-hidden">
              <iframe src={previewUrl} className="w-full h-full" title="PDF Preview" />
            </div>
          </div>
        </div>
      )}

      <div className="grid gap-4">
        {items.length === 0 ? (
          <Card className="shadow-sm">
            <CardContent className="py-12 text-center text-gray-500">
              Aucune facture
            </CardContent>
          </Card>
        ) : (
          items.map((item) => (
            <Card key={item.id} className="shadow-sm hover:shadow-sm transition-shadow">
              <CardContent className="p-6">
                <div className="flex justify-between items-start">
                  <div className="flex items-start space-x-3 flex-1">
                    <Receipt className="h-6 w-6 text-indigo-600 mt-1" />
                    <div className="flex-1">
                      <h3 className="text-lg font-semibold">Facture #{item.numero}</h3>
                      <p className="text-sm text-gray-500">Émise le {formatDate(item.date_emission)}</p>
                      <p className="text-sm text-gray-500">Échéance le {formatDate(item.date_echeance)}</p>
                      <div className="mt-2 space-y-1">
                        <p className="text-sm text-gray-600">HT: {(item.total_ht / 100).toFixed(2)} € | TVA: {item.tva_pourcent}%</p>
                        <p className="text-lg font-semibold text-indigo-600">{(item.total_ttc / 100).toFixed(2)} € TTC</p>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button size="sm" variant="secondary" onClick={() => handleEdit(item)}>
                          <Edit2 className="h-3 w-3 mr-1" />
                          Modifier
                        </Button>
                        {item.pdf_path && (
                          <>
                            <Button size="sm" variant="secondary" onClick={() => handlePreview(item)}>
                              <Eye className="h-3 w-3 mr-1" />
                              Aperçu
                            </Button>
                            <Button size="sm" variant="secondary" onClick={() => handleDownload(item)}>
                              <Download className="h-3 w-3 mr-1" />
                              Télécharger
                            </Button>
                            <Button size="sm" variant="secondary" onClick={() => handleSendEmail(item)}>
                              <Mail className="h-3 w-3 mr-1" />
                              Envoyer
                            </Button>
                          </>
                        )}
                      </div>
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
