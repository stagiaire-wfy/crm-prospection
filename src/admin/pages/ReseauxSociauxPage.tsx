// @ts-nocheck -- code importé de Crm-wfy, typage à nettoyer progressivement
import React, { useState, useEffect } from 'react';
import { DeleteMetricButton } from '../components/DeleteMetricButton';
import { supabase } from '../lib/supabase';
import { Card, CardContent } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Share2, Instagram, Facebook, Linkedin } from 'lucide-react';
import { formatDate } from '../utils/format';

interface SocialMetric {
  id: string;
  date: string;
  reseau: string;
  nombre_posts: number | null;
  nombre_visuels_fournis: number | null;
  nombre_articles_blog_publies: number | null;
  client_id: string;
  clients: {
    prenom: string;
    nom: string;
    entreprise: string | null;
  } | null;
}

const RESEAUX_CONFIG: Record<string, { label: string; icon: any; color: string }> = {
  instagram: { label: 'Instagram', icon: Instagram, color: 'text-pink-600' },
  facebook: { label: 'Facebook', icon: Facebook, color: 'text-blue-600' },
  linkedin: { label: 'LinkedIn', icon: Linkedin, color: 'text-blue-700' },
  autre: { label: 'Autre', icon: Share2, color: 'text-gray-600' },
};

export const ReseauxSociauxPage: React.FC = () => {
  const [items, setItems] = useState<SocialMetric[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [stats, setStats] = useState({
    totalPosts: 0,
    totalVisuels: 0,
    totalArticles: 0,
  });

  useEffect(() => {
    loadItems();
  }, []);

  const loadItems = async () => {
    try {
      setLoadError(false);
      const { data, error } = await supabase
        .from('social_metrics')
        .select('*, clients(prenom, nom, entreprise)')
        .order('date', { ascending: false })
        .limit(50);
      if (error) throw error;

      setItems(data || []);

      setStats({
        totalPosts: (data || []).reduce((sum, item) => sum + (item.nombre_posts ?? 0), 0),
        totalVisuels: (data || []).reduce((sum, item) => sum + (item.nombre_visuels_fournis ?? 0), 0),
        totalArticles: (data || []).reduce((sum, item) => sum + (item.nombre_articles_blog_publies ?? 0), 0),
      });
    } catch (error) {
      console.error('Error:', error);
      setLoadError(true);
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Réseaux sociaux</h1>
        <p className="mt-1 text-sm text-slate-500">Statistiques et activités sur les réseaux sociaux</p>
      </div>
      {loadError && <p role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-700">Impossible de charger les activités. Réessayez en actualisant la page.</p>}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="shadow-sm">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Posts totaux</p>
                <p className="text-2xl font-semibold text-gray-900 mt-1">
                  {stats.totalPosts}
                </p>
              </div>
              <Share2 className="h-8 w-8 text-indigo-600" />
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Visuels fournis</p>
                <p className="text-2xl font-semibold text-gray-900 mt-1">
                  {stats.totalVisuels}
                </p>
              </div>
              <Share2 className="h-8 w-8 text-purple-600" />
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Articles blog</p>
                <p className="text-2xl font-semibold text-gray-900 mt-1">
                  {stats.totalArticles}
                </p>
              </div>
              <Share2 className="h-8 w-8 text-green-600" />
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="shadow-sm">
        <CardContent className="p-6">
          <h2 className="text-xl font-semibold mb-4">Dernières activités par client</h2>
          {items.length === 0 ? (
            <div className="py-12 text-center text-gray-500">
              Aucune activité réseaux sociaux
            </div>
          ) : (
            <div className="space-y-4">
              {items.map((item) => {
                const config = RESEAUX_CONFIG[item.reseau] || RESEAUX_CONFIG.autre;
                const Icon = config.icon;
                const clientName = item.clients ? `${item.clients.prenom} ${item.clients.nom}`.trim() : 'Client supprimé';
                return (
                  <div key={item.id} className="relative flex items-center justify-between p-4 pr-14 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors">
                    <DeleteMetricButton table="social_metrics" id={item.id} label={`${clientName} · ${config.label} · ${formatDate(item.date)}`} onDeleted={loadItems} className="absolute right-3 top-1/2 -translate-y-1/2" />
                    <div className="flex items-center space-x-3 flex-1">
                      <Icon className={`h-6 w-6 ${config.color}`} />
                      <div>
                        <div className="flex items-center space-x-2">
                          <p className="font-medium text-gray-900">
                            {clientName}
                          </p>
                          <Badge variant="gray">{config.label}</Badge>
                        </div>
                        {item.clients?.entreprise && (
                          <p className="text-sm text-gray-500">{item.clients.entreprise}</p>
                        )}
                        <p className="text-xs text-gray-400 mt-1">{formatDate(item.date)}</p>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-8 text-right">
                      <div>
                        <p className="text-xs text-gray-500">Posts</p>
                        <p className="text-lg font-semibold text-indigo-600">{item.nombre_posts ?? 0}</p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500">Visuels</p>
                        <p className="text-lg font-semibold text-indigo-600">{item.nombre_visuels_fournis ?? 0}</p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500">Articles</p>
                        <p className="text-lg font-semibold text-indigo-600">{item.nombre_articles_blog_publies ?? 0}</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
