// @ts-nocheck -- code importé de Crm-wfy, typage à nettoyer progressivement
import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { ExchangesTab } from '../components/ExchangesTab';
import { CahierChargesTab } from '../components/CahierChargesTab';
import { TodosTab } from '../components/TodosTab';
import { DevisTab } from '../components/DevisTab';
import OverviewTab from '../components/OverviewTab';
import { FacturesTab } from '../components/FacturesTab';
import { AbonnementsTab } from '../components/AbonnementsTab';
import { SeoTab } from '../components/SeoTab';
import { SocialTab } from '../components/SocialTab';
import { CredentialsTab } from '../components/CredentialsTab';
import { ReportsTab } from '../components/ReportsTab';
import { LayoutDashboard, ArrowLeft, BarChart3, Trash2, CreditCard as Edit, Mail, Phone, Building2, MapPin, Globe, FileText, CheckSquare, Receipt, CreditCard, TrendingUp, Share2, MessageSquare, KeyRound } from 'lucide-react';
import { formatDate, getClientStatusLabel, formatPrenom, formatNom } from '../utils/format';
import InfoTip from '../../ui/InfoTip';
import DeleteClientDialog from '../components/DeleteClientDialog';
import type { Database } from '../lib/database.types';
import FormuleBanner from '../components/FormuleBanner';
import { formuleOf, loadRecurring, offerName, type Recurring } from '../lib/formule';
import { useBrand } from '../../contexts/BrandContext';

type Client = Database['public']['Tables']['clients']['Row'];

type TabType = 'apercu' | 'rapports' | 'infos' | 'echanges' | 'cahier' | 'todos' | 'devis' | 'factures' | 'abonnements' | 'seo' | 'social' | 'credentials';

const GROUPS: { label: string; ids: TabType[] }[] = [
  { label: 'Suivi', ids: ['apercu', 'echanges', 'todos'] },
  { label: 'Facturation', ids: ['devis', 'factures', 'abonnements'] },
  { label: 'Projet', ids: ['cahier', 'seo', 'social', 'rapports', 'credentials'] },
];

export const ClientDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [client, setClient] = useState<Client | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabType>('apercu');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { brand } = useBrand();
  const offer = offerName(brand.code);
  const [sub, setSub] = useState<Recurring | undefined>();
  const [subKnown, setSubKnown] = useState(false);
  const [showAnyway, setShowAnyway] = useState(false);
  const refreshSub = () => { if (id) loadRecurring(id).then(m => { setSub(m.get(id)); setSubKnown(true); }).catch(e => console.error(e)); };
  // Relu à chaque changement d'onglet : l'abonnement peut avoir été modifié.
  useEffect(refreshSub, [id, activeTab]);

  useEffect(() => {
    if (id) {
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
      setClient(data);
    } catch (error) {
      console.error('Error loading client:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">Chargement...</div>
      </div>
    );
  }

  if (!client) {
    return (
      <div className="flex flex-col items-center justify-center h-64">
        <p className="text-gray-500 mb-4">Client non trouvé</p>
        <Button onClick={() => navigate('/clients')}>
          Retour à la liste
        </Button>
      </div>
    );
  }

  const tabs = [
    { id: 'apercu' as TabType, label: 'Vue d\'ensemble', icon: LayoutDashboard, info: 'Où en est ce client : abonnement, montants, relances et factures.' },
    { id: 'rapports' as TabType, label: 'Rapports', icon: BarChart3, info: 'Générez un rapport PDF complet pour ce client, prévisualisez-le, enregistrez-le dans le CRM et envoyez-le en un clic. Tout est tracé.' },
    { id: 'echanges' as TabType, label: 'Échanges', icon: MessageSquare, info: 'Historique des appels, emails et rendez-vous avec ce client.' },
    { id: 'todos' as TabType, label: 'Tâches', icon: CheckSquare, info: 'Ce qu\'il reste à faire pour ce client.' },
    { id: 'devis' as TabType, label: 'Devis', icon: FileText, info: 'Propositions chiffrées envoyées à ce client.' },
    { id: 'factures' as TabType, label: 'Factures', icon: Receipt, info: 'Factures émises et leur état de paiement.' },
    { id: 'abonnements' as TabType, label: 'Abonnements', icon: CreditCard, info: 'Prestations facturées chaque mois.' },
    { id: 'credentials' as TabType, label: 'Accès & clés', icon: KeyRound, info: 'Identifiants et codes d\'accès du client (hébergement, domaine, outils). Visibles uniquement par les administrateurs.' },
    { id: 'cahier' as TabType, label: 'Cahier des charges', icon: FileText, info: 'Le besoin exprimé et les spécifications du projet.' },
    { id: 'seo' as TabType, label: 'SEO', icon: TrendingUp, info: 'Suivi du référencement du site du client.' },
    { id: 'social' as TabType, label: 'Réseaux sociaux', icon: Share2, info: 'Publications et résultats sur les réseaux du client.' },
  ];
  const formule = subKnown ? formuleOf(client.statut, sub) : null;
  const notIncluded = formule === 'oneshot' && !showAnyway && (activeTab === 'seo' || activeTab === 'social');
  const initials = `${client.prenom?.[0] ?? ''}${client.nom?.[0] ?? ''}`.toUpperCase();
  const PILL: Record<string, string> = { client: 'bg-emerald-50 text-emerald-700', en_negociation: 'bg-amber-50 text-amber-700', prospect: 'bg-slate-100 text-slate-600', resilie: 'bg-red-50 text-red-700' };
  const rows: { icon: React.ElementType; label: string; value: React.ReactNode }[] = [
    { icon: Mail, label: 'Email', value: <a href={`mailto:${client.email}`} className="hover:underline">{client.email}</a> },
    client.telephone && { icon: Phone, label: 'Téléphone', value: <a href={`tel:${client.telephone}`} className="hover:underline">{client.telephone}</a> },
    client.entreprise && { icon: Building2, label: 'Entreprise', value: <>{client.entreprise}{client.siret && <span className="ml-2 text-xs text-slate-400">SIRET {client.siret}</span>}</> },
    client.adresse && { icon: MapPin, label: 'Adresse', value: `${client.adresse}, ${client.code_postal ?? ''} ${client.ville ?? ''}`.trim() },
    client.url_site && { icon: Globe, label: 'Site web', value: <a href={client.url_site} target="_blank" rel="noopener noreferrer" className="hover:underline">{client.url_site.replace(/^https?:\/\//, '')}</a> },
    { icon: FileText, label: 'Créé le', value: formatDate(client.created_at) },
  ].filter(Boolean) as { icon: React.ElementType; label: string; value: React.ReactNode }[];

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div>
        <button onClick={() => navigate('/clients')} className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-900"><ArrowLeft className="h-4 w-4" />Clients</button>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <span className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-full bg-slate-900 text-sm font-semibold text-white">{initials}</span>
            <div>
              <h1 className="flex flex-wrap items-center gap-2.5 text-2xl font-semibold tracking-tight text-slate-900">{formatPrenom(client.prenom)} {formatNom(client.nom)}<span className={`rounded-md px-2 py-0.5 text-xs font-medium ${PILL[client.statut] ?? PILL.prospect}`}>{getClientStatusLabel(client.statut)}</span></h1>
              <p className="mt-0.5 text-sm text-slate-500">{client.entreprise || 'Particulier'}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 self-start sm:self-auto">
            <button onClick={() => navigate(`/clients/${id}/edit`)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"><Edit className="h-4 w-4" />Modifier</button>
            <button onClick={() => setConfirmDelete(true)} aria-label="Supprimer" title="Supprimer" className="rounded-lg border border-slate-300 bg-white p-2 text-slate-400 hover:border-red-200 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-5 lg:flex-row-reverse lg:items-start">
        <nav aria-label="Rubriques du client" className="rounded-xl border border-slate-200 bg-white p-2 lg:sticky lg:top-20 lg:w-52 lg:flex-shrink-0">
          {GROUPS.map(group => (
            <div key={group.label} className="mb-2 last:mb-0">
              <p className="px-2.5 pb-1 pt-1.5 text-[11px] font-medium text-slate-400">{group.label}</p>
              <div className="grid grid-cols-2 gap-0.5 sm:grid-cols-3 lg:grid-cols-1">
                {group.ids.map(tabId => tabs.find(t => t.id === tabId)!).map(tab => (
                  <button key={tab.id} type="button" onClick={() => setActiveTab(tab.id)} aria-current={activeTab === tab.id ? 'page' : undefined} className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors ${activeTab === tab.id ? 'bg-slate-100 font-medium text-slate-900' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}`}>
                    <tab.icon className="h-4 w-4 flex-shrink-0" /><span className="truncate">{tab.label}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </nav>

        <div className="min-w-0 flex-1 space-y-5">
          <div className="flex items-center gap-1.5">
            <h2 className="text-lg font-semibold text-slate-900">{tabs.find(t => t.id === activeTab)?.label}</h2>
            <InfoTip text={tabs.find(t => t.id === activeTab)?.info ?? ''} />
          </div>
          {activeTab === 'apercu' && formule && id && <FormuleBanner clientId={id} offer={offer} formule={formule} sub={sub} onActivated={() => { refreshSub(); void loadClient(); }} onManage={() => setActiveTab('abonnements')} />}
        {activeTab === 'apercu' && id && <OverviewTab clientId={id} onAllInvoices={() => setActiveTab('factures')} />}
        {activeTab === 'apercu' && (
      <section className="rounded-xl border border-slate-200 bg-white">
        <dl className="grid gap-px overflow-hidden rounded-xl bg-slate-100 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map(r => (
            <div key={r.label} className="flex items-start gap-3 bg-white px-5 py-3.5">
              <r.icon className="mt-0.5 h-4 w-4 flex-shrink-0 text-slate-400" />
              <div className="min-w-0"><dt className="text-xs text-slate-400">{r.label}</dt><dd className="truncate text-sm text-slate-900">{r.value}</dd></div>
            </div>
          ))}
        </dl>
        {client.notes_internes && <div className="border-t border-slate-100 px-5 py-4"><p className="mb-1 text-xs text-slate-400">Notes internes</p><p className="whitespace-pre-wrap text-sm text-slate-700">{client.notes_internes}</p></div>}
      </section>
        )}
        {activeTab === 'rapports' && id && <ReportsTab clientId={id} clientEmail={client.email} />}
        {activeTab === 'echanges' && id && <ExchangesTab clientId={id} />}
        {activeTab === 'todos' && id && <TodosTab clientId={id} />}
        {activeTab === 'devis' && id && <DevisTab clientId={id} />}
        {activeTab === 'factures' && id && <FacturesTab clientId={id} />}
        {activeTab === 'abonnements' && id && <AbonnementsTab clientId={id} />}
        {activeTab === 'credentials' && id && <CredentialsTab clientId={id} />}
        {activeTab === 'cahier' && id && <CahierChargesTab clientId={id} />}
        {notIncluded && (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center">
            <p className="text-sm font-medium text-slate-700">{activeTab === 'seo' ? 'Le référencement' : 'Les réseaux sociaux'} : non inclus pour un client one-shot</p>
            <p className="mt-1 text-sm text-slate-400">Le suivi fait partie de {offer}.</p>
            <button onClick={() => setShowAnyway(true)} className="mt-3 text-sm font-medium text-blue-600 hover:text-blue-800">Afficher quand même</button>
          </div>
        )}
        {!notIncluded && activeTab === 'seo' && id && <SeoTab clientId={id} />}
        {!notIncluded && activeTab === 'social' && id && <SocialTab clientId={id} />}
        </div>
      </div>
      {confirmDelete && <DeleteClientDialog clients={[{ id: client.id, label: `${formatPrenom(client.prenom)} ${formatNom(client.nom)}${client.entreprise ? ` · ${client.entreprise}` : ''}` }]} onClose={() => setConfirmDelete(false)} onDeleted={() => navigate('/clients')} />}
    </div>
  );
};
