// @ts-nocheck -- code importé de Crm-wfy, typage à nettoyer progressivement
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Users, FileText, Receipt, CreditCard, TrendingUp, Euro, Bell, Ligature as FileSignature, Clock } from 'lucide-react';
import { formatCurrency, formatDate } from '../utils/format';

interface DashboardStats {
  totalClients: number;
  prospects: number;
  devisEnCours: number;
  facturesImpayees: number;
  abonnementsActifs: number;
  caThisMonth: number;
  caPreviousMonth: number;
}

interface PendingRappel {
  id: string;
  type_document: 'devis' | 'contrat';
  document_id: string;
  due_date: string;
  delai_jours: number;
  note: string;
  client_id: string;
  clients?: { prenom: string; nom: string };
  document_numero?: string;
}

export const DashboardPage: React.FC = () => {
  const [stats, setStats] = useState<DashboardStats>({
    totalClients: 0, prospects: 0, devisEnCours: 0,
    facturesImpayees: 0, abonnementsActifs: 0, caThisMonth: 0, caPreviousMonth: 0,
  });
  const [pendingRappels, setPendingRappels] = useState<PendingRappel[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => { loadDashboardData(); loadPendingRappels(); }, []);

  const loadPendingRappels = async () => {
    const { data } = await supabase
      .from('rappels')
      .select('*, clients(prenom, nom)')
      .eq('statut', 'en_attente')
      .lte('due_date', new Date().toISOString())
      .order('due_date', { ascending: true })
      .limit(10);
    if (!data) return;

    const devisIds = data.filter(r => r.type_document === 'devis').map(r => r.document_id);
    const contratIds = data.filter(r => r.type_document === 'contrat').map(r => r.document_id);

    const [devisData, contratsData] = await Promise.all([
      devisIds.length ? supabase.from('devis').select('id, numero').in('id', devisIds) : { data: [] },
      contratIds.length ? supabase.from('contrats').select('id, numero').in('id', contratIds) : { data: [] },
    ]);

    const devisMap = Object.fromEntries((devisData.data || []).map(d => [d.id, d.numero]));
    const contratsMap = Object.fromEntries((contratsData.data || []).map(c => [c.id, c.numero]));

    setPendingRappels(data.map(r => ({
      ...r,
      document_numero: r.type_document === 'devis' ? devisMap[r.document_id] : contratsMap[r.document_id],
    })));
  };

  const markRappelDone = async (id: string) => {
    await supabase.from('rappels').update({ statut: 'fait' }).eq('id', id);
    setPendingRappels(prev => prev.filter(r => r.id !== id));
  };

  const loadDashboardData = async () => {
    try {
      const currentDate = new Date();
      const firstDayThisMonth = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
      const firstDayPreviousMonth = new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1);
      const lastDayPreviousMonth = new Date(currentDate.getFullYear(), currentDate.getMonth(), 0);

      const [
        clientsResult, prospectsResult, devisResult, facturesResult,
        abonnementsResult, caThisMonthResult, caPreviousMonthResult,
      ] = await Promise.all([
        supabase.from('clients').select('id', { count: 'exact', head: true }).eq('statut', 'client'),
        supabase.from('clients').select('id', { count: 'exact', head: true }).in('statut', ['prospect', 'en_negociation']),
        supabase.from('devis').select('id', { count: 'exact', head: true }).eq('statut', 'envoye'),
        supabase.from('factures').select('id', { count: 'exact', head: true }).in('statut', ['envoyee', 'en_retard']),
        supabase.from('abonnements').select('id', { count: 'exact', head: true }).eq('statut', 'actif'),
        supabase.from('factures').select('total_ttc').eq('statut', 'payee').gte('paid_at', firstDayThisMonth.toISOString()),
        supabase.from('factures').select('total_ttc').eq('statut', 'payee')
          .gte('paid_at', firstDayPreviousMonth.toISOString())
          .lte('paid_at', lastDayPreviousMonth.toISOString()),
      ]);

      setStats({
        totalClients: clientsResult.count || 0,
        prospects: prospectsResult.count || 0,
        devisEnCours: devisResult.count || 0,
        facturesImpayees: facturesResult.count || 0,
        abonnementsActifs: abonnementsResult.count || 0,
        caThisMonth: caThisMonthResult.data?.reduce((sum, f) => sum + f.total_ttc, 0) || 0,
        caPreviousMonth: caPreviousMonthResult.data?.reduce((sum, f) => sum + f.total_ttc, 0) || 0,
      });
    } catch (error) {
      console.error('Error loading dashboard data:', error);
    } finally {
      setLoading(false);
    }
  };

  const statCards = [
    { title: 'Clients actifs',      value: stats.totalClients,     icon: Users,       color: 'text-blue-600',   bg: 'bg-blue-100',   link: '/clients?statut=client' },
    { title: 'Prospects',           value: stats.prospects,        icon: Users,       color: 'text-yellow-600', bg: 'bg-yellow-100', link: '/clients?statut=prospect' },
    { title: 'Devis en cours',      value: stats.devisEnCours,     icon: FileText,    color: 'text-blue-600',   bg: 'bg-blue-100',   link: '/devis?statut=envoye' },
    { title: 'Factures impayées',   value: stats.facturesImpayees, icon: Receipt,     color: 'text-red-600',    bg: 'bg-red-100',    link: '/factures?statut=en_retard' },
    { title: 'Abonnements actifs',  value: stats.abonnementsActifs,icon: CreditCard,  color: 'text-green-600',  bg: 'bg-green-100',  link: '/abonnements?statut=actif' },
  ];

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <div className="text-gray-500">Chargement...</div>
    </div>
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Dashboard</h1>
        <p className="mt-1 text-sm text-slate-500">Vue d'ensemble de votre activité</p>
      </div>

      {/* Rappels urgents */}
      {pendingRappels.length > 0 && (
        <div className="bg-white rounded-xl border border-amber-200 shadow-sm overflow-hidden">
          <div className="flex items-center gap-3 px-5 py-4 bg-amber-50 border-b border-amber-100">
            <Bell className="h-5 w-5 text-amber-500" />
            <h2 className="font-semibold text-amber-800 text-sm">
              {pendingRappels.length} relance{pendingRappels.length > 1 ? 's' : ''} à effectuer
            </h2>
          </div>
          <div className="divide-y divide-gray-50">
            {pendingRappels.map(r => {
              const daysLate = Math.ceil((Date.now() - new Date(r.due_date).getTime()) / 86400000);
              return (
                <div key={r.id} className="flex items-center gap-4 px-5 py-3.5 hover:bg-gray-50/50 transition-colors">
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                    r.type_document === 'devis' ? 'bg-blue-50' : 'bg-slate-100'
                  }`}>
                    {r.type_document === 'devis'
                      ? <FileText className="h-4 w-4 text-blue-500" />
                      : <FileSignature className="h-4 w-4 text-slate-500" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-gray-800">
                        {r.clients ? `${r.clients.prenom} ${r.clients.nom}` : '—'}
                      </span>
                      <span className="text-xs text-gray-400">·</span>
                      <span className="text-xs text-gray-500 capitalize">{r.type_document} {r.document_numero}</span>
                      <span className="text-xs text-gray-400">·</span>
                      <span className="text-xs text-gray-500">J+{r.delai_jours}</span>
                    </div>
                    {r.note && <p className="text-xs text-gray-400 truncate mt-0.5">{r.note}</p>}
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className={`text-xs font-medium px-2 py-1 rounded-full ${
                      daysLate > 0 ? 'bg-red-50 text-red-600' : 'bg-amber-50 text-amber-600'
                    }`}>
                      {daysLate > 0 ? `${daysLate}j de retard` : "Aujourd'hui"}
                    </span>
                    <Link
                      to={`/${r.type_document === 'devis' ? 'devis' : 'contrats'}`}
                      className="text-xs text-blue-600 hover:underline font-medium"
                    >
                      Voir
                    </Link>
                    <button
                      onClick={() => markRappelDone(r.id)}
                      className="flex items-center gap-1 text-xs text-green-600 font-medium hover:text-green-800 transition-colors"
                    >
                      <Clock className="h-3.5 w-3.5" />
                      Fait
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {statCards.map((stat) => (
          <Link key={stat.title} to={stat.link}>
            <Card className="hover:shadow-sm transition-shadow">
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-gray-600">{stat.title}</p>
                    <p className="text-3xl font-semibold text-gray-900 mt-2">{stat.value}</p>
                  </div>
                  <div className={`p-3 rounded-full ${stat.bg}`}>
                    <stat.icon className={`h-6 w-6 ${stat.color}`} />
                  </div>
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center">
              <Euro className="h-5 w-5 mr-2 text-green-600" />
              Chiffre d'affaires
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div>
                <p className="text-sm text-gray-600">Ce mois-ci</p>
                <p className="text-2xl font-semibold text-gray-900">{formatCurrency(stats.caThisMonth)}</p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Mois dernier</p>
                <p className="text-xl font-semibold text-gray-700">{formatCurrency(stats.caPreviousMonth)}</p>
              </div>
              {stats.caPreviousMonth > 0 && (
                <div className="pt-4 border-t">
                  <p className="text-sm text-gray-600">
                    Évolution:{' '}
                    <span className={`font-semibold ${stats.caThisMonth >= stats.caPreviousMonth ? 'text-green-600' : 'text-red-600'}`}>
                      {((stats.caThisMonth - stats.caPreviousMonth) / stats.caPreviousMonth * 100).toFixed(1)}%
                    </span>
                  </p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center">
              <TrendingUp className="h-5 w-5 mr-2 text-blue-600" />
              Actions rapides
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              <Link to="/clients/new" className="block w-full px-4 py-3 text-left text-sm font-medium text-gray-700 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors">
                Nouveau client
              </Link>
              <Link to="/devis" className="block w-full px-4 py-3 text-left text-sm font-medium text-gray-700 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors">
                Créer un devis
              </Link>
              <Link to="/contrats" className="block w-full px-4 py-3 text-left text-sm font-medium text-gray-700 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors">
                Nouveau contrat
              </Link>
              <Link to="/factures" className="block w-full px-4 py-3 text-left text-sm font-medium text-gray-700 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors">
                Créer une facture
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
