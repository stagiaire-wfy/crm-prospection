// @ts-nocheck -- code importé de Crm-wfy, typage à nettoyer progressivement
import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { Card, CardHeader, CardTitle, CardContent } from './ui/Card';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { Badge } from './ui/Badge';
import { FileText, Plus, X, Upload, Download, Mail, Receipt } from 'lucide-react';
import { paiementDevis } from '../lib/devis';
import { formatDate } from '../utils/format';
import { uploadFile, downloadFile } from '../services/storage.service';
import { sendDocumentByEmail, convertDevisToFacture } from '../services/documents.service';

interface Devis {
  id: string;
  numero: string;
  date_emission: string;
  date_validite: string | null;
  statut: string;
  total_ttc: number;
  total_ht: number;
  tva_pourcent: number;
  pdf_path: string | null;
}

const STATUT_COLORS: Record<string, 'blue' | 'green' | 'red' | 'gray'> = {
  brouillon: 'gray',
  envoye: 'blue',
  accepte: 'green',
  refuse: 'red',
  expire: 'gray',
};

export const DevisTab: React.FC<{ clientId: string }> = ({ clientId }) => {
  const { user } = useAuth();
  const [items, setItems] = useState<Devis[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [formData, setFormData] = useState({
    numero: '',
    date_emission: new Date().toISOString().split('T')[0],
    date_validite: '',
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
        .from('devis')
        .select('*, factures!related_devis_id(numero, statut, total_ttc)')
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
        const fileName = `devis_${clientId}_${Date.now()}.pdf`;
        pdfPath = await uploadFile(pdfFile, `clients/${clientId}/devis/${fileName}`);
      }

      const { error } = await supabase
        .from('devis')
        .insert([{
          client_id: clientId,
          numero: formData.numero,
          date_emission: formData.date_emission,
          date_validite: formData.date_validite || null,
          total_ht: totalHt,
          tva_pourcent: tva,
          total_ttc: totalTtc,
          statut: formData.statut,
          pdf_path: pdfPath,
          created_by_user_id: user.id,
        }]);

      if (error) throw error;
      setShowForm(false);
      setPdfFile(null);
      setFormData({
        numero: '',
        date_emission: new Date().toISOString().split('T')[0],
        date_validite: '',
        total_ht: '',
        tva_pourcent: '20',
        statut: 'brouillon',
      });
      loadItems();
    } catch (error) {
      console.error('Error:', error);
      alert('Erreur lors de la création du devis');
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = async (devis: Devis) => {
    if (!devis.pdf_path) return;
    try {
      await downloadFile(devis.pdf_path, `devis_${devis.numero}.pdf`);
    } catch (error) {
      console.error('Error:', error);
      alert('Erreur lors du téléchargement');
    }
  };

  const handleSendEmail = async (devis: Devis) => {
    if (!confirm(`Envoyer le devis ${devis.numero} au client par email ?`)) return;
    try {
      const to = await sendDocumentByEmail({ kind: 'devis', id: devis.id, numero: devis.numero, clientId, pdfPath: devis.pdf_path });
      alert(`Devis envoyé à ${to}.`);
      loadItems();
    } catch (e) { alert(`Envoi impossible : ${e.message}`); }
  };

  const handleConvert = async (devis: Devis) => {
    try {
      const r = await convertDevisToFacture(devis.id);
      alert(r.existing ? `Une facture existe déjà pour ce devis : ${r.numero}.` : `Facture ${r.numero} créée en brouillon. Retrouvez-la dans l'onglet Factures.`);
    } catch (e) { alert(`Création impossible : ${e.message}`); }
  };

  if (loading) return <div className="text-center py-8">Chargement...</div>;

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        {!showForm ? (
          <Button size="sm" onClick={() => setShowForm(true)}>
            <Plus className="h-4 w-4 mr-2" />
            Nouveau devis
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
            <CardTitle>Nouveau devis</CardTitle>
          </CardHeader>
          <CardContent className="pt-6">
            <form onSubmit={handleSubmit} className="space-y-4">
              <Input
                label="Numéro de devis *"
                value={formData.numero}
                onChange={(e) => setFormData({ ...formData, numero: e.target.value })}
                placeholder="DEV-2024-001"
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
                  label="Date de validité"
                  type="date"
                  value={formData.date_validite}
                  onChange={(e) => setFormData({ ...formData, date_validite: e.target.value })}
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
                  <option value="envoye">Envoyé</option>
                  <option value="accepte">Accepté</option>
                  <option value="refuse">Refusé</option>
                  <option value="expire">Expiré</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  <Upload className="h-4 w-4 inline mr-2" />
                  Fichier PDF (optionnel)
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
                <Button type="button" variant="secondary" onClick={() => setShowForm(false)}>
                  Annuler
                </Button>
                <Button type="submit" disabled={uploading}>
                  {uploading ? 'Création en cours...' : 'Créer le devis'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4">
        {items.length === 0 ? (
          <Card className="shadow-sm">
            <CardContent className="py-12 text-center text-gray-500">
              Aucun devis
            </CardContent>
          </Card>
        ) : (
          items.map((item) => (
            <Card key={item.id} className="shadow-sm hover:shadow-sm transition-shadow">
              <CardContent className="p-6">
                <div className="flex justify-between items-start">
                  <div className="flex items-start space-x-3 flex-1">
                    <FileText className="h-6 w-6 text-indigo-600 mt-1" />
                    <div className="flex-1">
                      <h3 className="text-lg font-semibold">Devis #{item.numero}</h3>
                      {item.factures?.length > 0 && <p className="text-sm text-gray-500">Facturé : {item.factures.map(f => f.numero).join(', ')}</p>}
                      <p className="text-sm text-gray-500">Émis le {formatDate(item.date_emission)}</p>
                      {item.date_validite && (
                        <p className="text-sm text-gray-500">Valide jusqu'au {formatDate(item.date_validite)}</p>
                      )}
                      <div className="mt-2 space-y-1">
                        <p className="text-sm text-gray-600">HT: {(item.total_ht / 100).toFixed(2)} € | TVA: {item.tva_pourcent}%</p>
                        <p className="text-lg font-semibold text-indigo-600">{(item.total_ttc / 100).toFixed(2)} € TTC</p>
                      </div>
                      {item.pdf_path && (
                        <div className="mt-3 flex space-x-2">
                          <Button size="sm" variant="secondary" onClick={() => handleDownload(item)}>
                            <Download className="h-3 w-3 mr-1" />
                            Télécharger PDF
                          </Button>
                          <Button size="sm" variant="secondary" onClick={() => handleSendEmail(item)}>
                            <Mail className="h-3 w-3 mr-1" />
                            Envoyer par email
                          </Button>
                          {item.statut === 'accepte' && !paiementDevis(item.total_ttc, item.factures) && (
                            <Button size="sm" onClick={() => handleConvert(item)}>
                              <Receipt className="h-3 w-3 mr-1" />
                              Créer la facture
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                  <Badge variant={STATUT_COLORS[item.statut] || 'gray'}>
                    {({ brouillon: 'Brouillon', envoye: 'Envoyé', accepte: 'Accepté', refuse: 'Refusé', expire: 'Expiré' })[item.statut] ?? item.statut}
                    {paiementDevis(item.total_ttc, item.factures) ? ` · ${paiementDevis(item.total_ttc, item.factures)}` : ''}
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
