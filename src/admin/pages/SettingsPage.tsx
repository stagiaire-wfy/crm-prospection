// @ts-nocheck -- code importé de Crm-wfy, typage à nettoyer progressivement
import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { PasswordChangeModal } from '../components/PasswordChangeModal';
import { ActiveSessionsModal } from '../components/ActiveSessionsModal';
import { userService } from '../services/user.service';
import { companyService, type CompanySettings } from '../services/company.service';
import {
  User,
  Mail,
  Shield,
  Lock,
  Bell,
  Globe,
  Database,
  CreditCard,
  FileText,
  Download,
  Trash2,
  Info,
  Building2,
  Phone,
  MapPin,
  Save,
  AlertCircle,
  Check,
  Loader2,
} from 'lucide-react';

export const SettingsPage: React.FC = () => {
  const { profile, isAdmin, user } = useAuth();
  const [isEditing, setIsEditing] = useState(false);
  const [isEditingCompany, setIsEditingCompany] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingCompany, setLoadingCompany] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [companyError, setCompanyError] = useState('');
  const [companySuccess, setCompanySuccess] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [showSessionsModal, setShowSessionsModal] = useState(false);
  const [companySettings, setCompanySettings] = useState<CompanySettings | null>(null);

  const [formData, setFormData] = useState({
    prenom: '',
    nom: '',
  });

  const [companyFormData, setCompanyFormData] = useState({
    company_name: '',
    siret: '',
    address: '',
    postal_code: '',
    city: '',
    phone: '',
    email: '',
    currency: 'EUR',
  });

  useEffect(() => {
    if (profile) {
      setFormData({
        prenom: profile.prenom || '',
        nom: profile.nom || '',
      });
    }
  }, [profile]);

  useEffect(() => {
    loadCompanySettings();
  }, []);

  const loadCompanySettings = async () => {
    try {
      const settings = await companyService.getSettings();
      if (settings) {
        setCompanySettings(settings);
        setCompanyFormData({
          company_name: settings.company_name,
          siret: settings.siret,
          address: settings.address,
          postal_code: settings.postal_code,
          city: settings.city,
          phone: settings.phone,
          email: settings.email,
          currency: settings.currency,
        });
      }
    } catch (err: any) {
      console.error('Error loading company settings:', err);
    }
  };

  const handleSave = async () => {
    if (!user) return;

    setLoading(true);
    setError('');
    setSuccess(false);

    try {
      await userService.updateProfile(user.id, {
        prenom: formData.prenom,
        nom: formData.nom,
      });
      setSuccess(true);
      setIsEditing(false);
      setTimeout(() => {
        setSuccess(false);
        window.location.reload();
      }, 1500);
    } catch (err: any) {
      setError(err.message || 'Erreur lors de la mise à jour du profil');
    } finally {
      setLoading(false);
    }
  };

  const handleCompanySave = async () => {
    if (!companySettings) return;

    setLoadingCompany(true);
    setCompanyError('');
    setCompanySuccess(false);

    try {
      await companyService.updateSettings(companySettings.id, companyFormData);
      setCompanySuccess(true);
      setIsEditingCompany(false);
      setTimeout(() => setCompanySuccess(false), 3000);
      await loadCompanySettings();
    } catch (err: any) {
      setCompanyError(err.message || 'Erreur lors de la mise à jour des paramètres');
    } finally {
      setLoadingCompany(false);
    }
  };

  if (!profile) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
      </div>
    );
  }

  return (
    <>
      <PasswordChangeModal
        isOpen={showPasswordModal}
        onClose={() => setShowPasswordModal(false)}
      />
      <ActiveSessionsModal
        isOpen={showSessionsModal}
        onClose={() => setShowSessionsModal(false)}
      />
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Société & facturation</h1>
        <p className="mt-1 text-sm text-slate-500">Gérez les paramètres de votre compte et de l'application</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <Card className="shadow-sm">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center">
                  <User className="h-5 w-5 mr-2 text-blue-600" />
                  Informations personnelles
                </CardTitle>
                {!isEditing ? (
                  <Button onClick={() => setIsEditing(true)} variant="outline" size="sm">
                    Modifier
                  </Button>
                ) : (
                  <div className="flex gap-2">
                    <Button onClick={() => {
                      setIsEditing(false);
                      setFormData({
                        prenom: profile.prenom || '',
                        nom: profile.nom || '',
                      });
                    }} variant="outline" size="sm" disabled={loading}>
                      Annuler
                    </Button>
                    <Button onClick={handleSave} size="sm" disabled={loading}>
                      <Save className="h-4 w-4 mr-1" />
                      {loading ? 'Enregistrement...' : 'Enregistrer'}
                    </Button>
                  </div>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {success && (
                <div className="p-3 bg-green-50 border border-green-200 rounded-lg flex items-center text-green-800">
                  <Check className="h-5 w-5 mr-2 flex-shrink-0" />
                  <p className="text-sm">Profil mis à jour avec succès</p>
                </div>
              )}
              {error && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg flex items-center text-red-800">
                  <AlertCircle className="h-5 w-5 mr-2 flex-shrink-0" />
                  <p className="text-sm">{error}</p>
                </div>
              )}
              <div>
                <label className="text-sm font-medium text-gray-700">Prénom</label>
                {isEditing ? (
                  <Input
                    value={formData.prenom}
                    onChange={(e) => setFormData({ ...formData, prenom: e.target.value })}
                    className="mt-1"
                  />
                ) : (
                  <p className="text-lg text-gray-900 mt-1">{profile.prenom || '-'}</p>
                )}
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700">Nom</label>
                {isEditing ? (
                  <Input
                    value={formData.nom}
                    onChange={(e) => setFormData({ ...formData, nom: e.target.value })}
                    className="mt-1"
                  />
                ) : (
                  <p className="text-lg text-gray-900 mt-1">{profile.nom || '-'}</p>
                )}
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700">Email</label>
                <p className="text-lg text-gray-900 flex items-center mt-1">
                  <Mail className="h-4 w-4 mr-2 text-gray-400" />
                  {profile.email || '-'}
                </p>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700">Rôle</label>
                <div className="mt-1">
                  <Badge variant={isAdmin ? 'green' : 'blue'}>
                    <Shield className="h-3 w-3 mr-1" />
                    {profile.role || '-'}
                  </Badge>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="shadow-sm">
            <CardHeader>
              <CardTitle className="flex items-center">
                <Lock className="h-5 w-5 mr-2 text-blue-600" />
                Sécurité
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                <div>
                  <p className="text-sm font-medium text-gray-900">Mot de passe</p>
                  <p className="text-xs text-gray-500 mt-0.5">Modifier votre mot de passe</p>
                </div>
                <Button variant="outline" size="sm" onClick={() => setShowPasswordModal(true)}>
                  Modifier
                </Button>
              </div>
              <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                <div>
                  <p className="text-sm font-medium text-gray-900">Authentification à deux facteurs</p>
                  <p className="text-xs text-gray-500 mt-0.5">Sécurisez votre compte avec 2FA</p>
                </div>
                <Button variant="outline" size="sm" disabled>
                  Bientôt disponible
                </Button>
              </div>
              <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                <div>
                  <p className="text-sm font-medium text-gray-900">Sessions actives</p>
                  <p className="text-xs text-gray-500 mt-0.5">Gérer les appareils connectés</p>
                </div>
                <Button variant="outline" size="sm" onClick={() => setShowSessionsModal(true)}>
                  Voir
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="shadow-sm">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center">
                  <Building2 className="h-5 w-5 mr-2 text-blue-600" />
                  Informations de l'entreprise
                </CardTitle>
                {!isEditingCompany ? (
                  <Button onClick={() => setIsEditingCompany(true)} variant="outline" size="sm">
                    Modifier
                  </Button>
                ) : (
                  <div className="flex gap-2">
                    <Button onClick={() => {
                      setIsEditingCompany(false);
                      if (companySettings) {
                        setCompanyFormData({
                          company_name: companySettings.company_name,
                          siret: companySettings.siret,
                          address: companySettings.address,
                          postal_code: companySettings.postal_code,
                          city: companySettings.city,
                          phone: companySettings.phone,
                          email: companySettings.email,
                          currency: companySettings.currency,
                        });
                      }
                    }} variant="outline" size="sm" disabled={loadingCompany}>
                      Annuler
                    </Button>
                    <Button onClick={handleCompanySave} size="sm" disabled={loadingCompany}>
                      <Save className="h-4 w-4 mr-1" />
                      {loadingCompany ? 'Enregistrement...' : 'Enregistrer'}
                    </Button>
                  </div>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {companySuccess && (
                <div className="p-3 bg-green-50 border border-green-200 rounded-lg flex items-center text-green-800">
                  <Check className="h-5 w-5 mr-2 flex-shrink-0" />
                  <p className="text-sm">Paramètres mis à jour avec succès</p>
                </div>
              )}
              {companyError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg flex items-center text-red-800">
                  <AlertCircle className="h-5 w-5 mr-2 flex-shrink-0" />
                  <p className="text-sm">{companyError}</p>
                </div>
              )}
              <div>
                <label className="text-sm font-medium text-gray-700">Nom de l'entreprise</label>
                {isEditingCompany ? (
                  <Input
                    value={companyFormData.company_name}
                    onChange={(e) => setCompanyFormData({ ...companyFormData, company_name: e.target.value })}
                    className="mt-1"
                  />
                ) : (
                  <p className="text-lg text-gray-900 mt-1">{companyFormData.company_name || '-'}</p>
                )}
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700">SIRET</label>
                {isEditingCompany ? (
                  <Input
                    value={companyFormData.siret}
                    onChange={(e) => setCompanyFormData({ ...companyFormData, siret: e.target.value })}
                    placeholder="123 456 789 00000"
                    className="mt-1"
                  />
                ) : (
                  <p className="text-lg text-gray-900 mt-1">{companyFormData.siret || '-'}</p>
                )}
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700">Adresse</label>
                {isEditingCompany ? (
                  <Input
                    value={companyFormData.address}
                    onChange={(e) => setCompanyFormData({ ...companyFormData, address: e.target.value })}
                    placeholder="123 Rue de la Paix"
                    className="mt-1"
                  />
                ) : (
                  <p className="text-lg text-gray-900 mt-1">{companyFormData.address || '-'}</p>
                )}
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-sm font-medium text-gray-700">Code postal</label>
                  {isEditingCompany ? (
                    <Input
                      value={companyFormData.postal_code}
                      onChange={(e) => setCompanyFormData({ ...companyFormData, postal_code: e.target.value })}
                      placeholder="75001"
                      className="mt-1"
                    />
                  ) : (
                    <p className="text-lg text-gray-900 mt-1">{companyFormData.postal_code || '-'}</p>
                  )}
                </div>
                <div>
                  <label className="text-sm font-medium text-gray-700">Ville</label>
                  {isEditingCompany ? (
                    <Input
                      value={companyFormData.city}
                      onChange={(e) => setCompanyFormData({ ...companyFormData, city: e.target.value })}
                      placeholder="Paris"
                      className="mt-1"
                    />
                  ) : (
                    <p className="text-lg text-gray-900 mt-1">{companyFormData.city || '-'}</p>
                  )}
                </div>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700 flex items-center">
                  <Phone className="h-4 w-4 mr-1" />
                  Téléphone
                </label>
                {isEditingCompany ? (
                  <Input
                    value={companyFormData.phone}
                    onChange={(e) => setCompanyFormData({ ...companyFormData, phone: e.target.value })}
                    placeholder="+33 1 23 45 67 89"
                    className="mt-1"
                  />
                ) : (
                  <p className="text-lg text-gray-900 mt-1">{companyFormData.phone || '-'}</p>
                )}
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700 flex items-center">
                  <Mail className="h-4 w-4 mr-1" />
                  Email de contact
                </label>
                {isEditingCompany ? (
                  <Input
                    value={companyFormData.email}
                    onChange={(e) => setCompanyFormData({ ...companyFormData, email: e.target.value })}
                    type="email"
                    className="mt-1"
                  />
                ) : (
                  <p className="text-lg text-gray-900 mt-1">{companyFormData.email || '-'}</p>
                )}
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700">Devise</label>
                {isEditingCompany ? (
                  <select
                    value={companyFormData.currency}
                    onChange={(e) => setCompanyFormData({ ...companyFormData, currency: e.target.value })}
                    className="w-full mt-1 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="EUR">Euro (€)</option>
                    <option value="USD">Dollar ($)</option>
                    <option value="ILS">Shekel (₪)</option>
                    <option value="GBP">Livre (£)</option>
                  </select>
                ) : (
                  <p className="text-lg text-gray-900 mt-1">
                    {companyFormData.currency === 'EUR' && 'Euro (€)'}
                    {companyFormData.currency === 'USD' && 'Dollar ($)'}
                    {companyFormData.currency === 'ILS' && 'Shekel (₪)'}
                    {companyFormData.currency === 'GBP' && 'Livre (£)'}
                  </p>
                )}
              </div>
            </CardContent>
          </Card>

          {isAdmin && (
            <>
              <Card className="shadow-sm">
                <CardHeader>
                  <CardTitle className="flex items-center">
                    <Bell className="h-5 w-5 mr-2 text-blue-600" />
                    Notifications
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                    <div>
                      <p className="text-sm font-medium text-gray-900">Notifications par email</p>
                      <p className="text-xs text-gray-500 mt-0.5">Recevoir des alertes par email</p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input type="checkbox" className="sr-only peer" defaultChecked />
                      <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                    </label>
                  </div>
                  <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                    <div>
                      <p className="text-sm font-medium text-gray-900">Nouveaux clients</p>
                      <p className="text-xs text-gray-500 mt-0.5">Alertes lors de nouveaux prospects</p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input type="checkbox" className="sr-only peer" defaultChecked />
                      <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                    </label>
                  </div>
                  <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                    <div>
                      <p className="text-sm font-medium text-gray-900">Factures en retard</p>
                      <p className="text-xs text-gray-500 mt-0.5">Alertes pour factures impayées</p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input type="checkbox" className="sr-only peer" defaultChecked />
                      <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                    </label>
                  </div>
                </CardContent>
              </Card>

              <Card className="shadow-sm">
                <CardHeader>
                  <CardTitle className="flex items-center">
                    <CreditCard className="h-5 w-5 mr-2 text-blue-600" />
                    Intégrations
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                    <div className="flex items-center">
                      <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center mr-3">
                        <CreditCard className="h-5 w-5 text-blue-600" />
                      </div>
                      <div>
                        <p className="text-sm font-medium text-gray-900">Stripe</p>
                        <p className="text-xs text-gray-500">Gestion des paiements</p>
                      </div>
                    </div>
                    <Badge variant="gray">Non configuré</Badge>
                  </div>
                  <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                    <div className="flex items-center">
                      <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center mr-3">
                        <Mail className="h-5 w-5 text-green-600" />
                      </div>
                      <div>
                        <p className="text-sm font-medium text-gray-900">Resend</p>
                        <p className="text-xs text-gray-500">Service d'emailing</p>
                      </div>
                    </div>
                    <Badge variant="green">Connecté</Badge>
                  </div>
                </CardContent>
              </Card>
            </>
          )}
        </div>

        <div className="space-y-6">
          <Card className="shadow-sm">
            <CardHeader>
              <CardTitle className="flex items-center">
                <Globe className="h-5 w-5 mr-2 text-blue-600" />
                Préférences
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="text-sm font-medium text-gray-700 flex items-center mb-2">
                  <Globe className="h-4 w-4 mr-1" />
                  Langue
                </label>
                <select className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500">
                  <option>Français</option>
                  <option>English</option>
                  <option>Español</option>
                </select>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700 flex items-center mb-2">
                  <MapPin className="h-4 w-4 mr-1" />
                  Fuseau horaire
                </label>
                <select className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500">
                  <option>Europe/Paris (GMT+1)</option>
                  <option>Europe/London (GMT+0)</option>
                  <option>America/New_York (GMT-5)</option>
                </select>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700 mb-2 block">Format de date</label>
                <select className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500">
                  <option>DD/MM/YYYY</option>
                  <option>MM/DD/YYYY</option>
                  <option>YYYY-MM-DD</option>
                </select>
              </div>
            </CardContent>
          </Card>

          <Card className="shadow-sm bg-slate-50 border-blue-200">
            <CardHeader>
              <CardTitle className="flex items-center">
                <Info className="h-5 w-5 mr-2 text-blue-600" />
                À propos
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div>
                <p className="text-xs text-gray-600 mb-1">Version</p>
                <p className="font-semibold text-gray-900">1.0.0</p>
              </div>
              <div>
                <p className="text-xs text-gray-600 mb-1">Dernière mise à jour</p>
                <p className="font-semibold text-gray-900">16 novembre 2025</p>
              </div>
              <div>
                <p className="text-xs text-gray-600 mb-1">Développé par</p>
                <p className="font-semibold text-gray-900">WebFitYou</p>
              </div>
              <div>
                <p className="text-xs text-gray-600 mb-1">Support</p>
                <p className="font-semibold text-blue-600">webfityou@gmail.com</p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
    </>
  );
};
