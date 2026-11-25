// @ts-nocheck -- code importé de Crm-wfy, typage à nettoyer progressivement
import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { Card, CardContent } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Calendar, Instagram, Facebook, Linkedin } from 'lucide-react';
import { formatDate } from '../utils/format';

interface CalendarItem {
  id: string;
  date_publication_prevue: string;
  reseau: string;
  type_contenu: string;
  titre_idee: string;
  contenu_bref: string | null;
  statut: string;
  client_id: string;
  clients: {
    prenom: string;
    nom: string;
    entreprise: string | null;
  };
}

const RESEAUX_CONFIG: Record<string, { label: string; icon: any; color: string }> = {
  instagram: { label: 'Instagram', icon: Instagram, color: 'text-pink-600' },
  facebook: { label: 'Facebook', icon: Facebook, color: 'text-blue-600' },
  linkedin: { label: 'LinkedIn', icon: Linkedin, color: 'text-blue-700' },
  autre: { label: 'Autre', icon: Calendar, color: 'text-gray-600' },
};

const STATUT_COLORS: Record<string, 'blue' | 'green' | 'red' | 'gray'> = {
  planifie: 'blue',
  en_redaction: 'gray',
  publie: 'green',
};

const TYPE_CONTENU_LABELS: Record<string, string> = {
  article_blog: 'Article blog',
  post_reseau: 'Post réseau',
  reel: 'Reel',
  carrousel: 'Carrousel',
  autre: 'Autre',
};

export const CalendrierEditorialPage: React.FC = () => {
  const [items, setItems] = useState<CalendarItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatut, setFilterStatut] = useState<string>('all');

  useEffect(() => {
    loadItems();
  }, []);

  const loadItems = async () => {
    try {
      const { data, error } = await supabase
        .from('editorial_calendar_items')
        .select('*, clients(prenom, nom, entreprise)')
        .order('date_publication_prevue', { ascending: true });
      if (error) throw error;
      setItems(data || []);
    } catch (error) {
      console.error('Error:', error);
    } finally {
      setLoading(false);
    }
  };

  const filteredItems = filterStatut === 'all'
    ? items
    : items.filter(item => item.statut === filterStatut);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">Chargement...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Calendrier éditorial</h1>
          <p className="mt-1 text-sm text-slate-500">Planifiez et suivez vos publications</p>
        </div>
      </div>

      <div className="flex items-center space-x-4">
        <label className="text-sm font-medium text-gray-700">Filtrer par statut:</label>
        <select
          value={filterStatut}
          onChange={(e) => setFilterStatut(e.target.value)}
          className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="all">Tous</option>
          <option value="planifie">Planifié</option>
          <option value="en_redaction">En rédaction</option>
          <option value="publie">Publié</option>
        </select>
      </div>

      <Card className="shadow-sm">
        <CardContent className="p-6">
          {filteredItems.length === 0 ? (
            <div className="py-12 text-center text-gray-500">
              Aucun contenu dans le calendrier éditorial
            </div>
          ) : (
            <div className="space-y-4">
              {filteredItems.map((item) => {
                const config = RESEAUX_CONFIG[item.reseau] || RESEAUX_CONFIG.autre;
                const Icon = config.icon;
                const today = new Date().toISOString().split('T')[0];
                const isPast = item.date_publication_prevue < today;
                const isToday = item.date_publication_prevue === today;

                return (
                  <div
                    key={item.id}
                    className={`p-4 rounded-lg border-l-4 ${
                      isPast ? 'border-gray-300 bg-gray-50' :
                      isToday ? 'border-green-500 bg-green-50' :
                      'border-indigo-500 bg-white shadow-sm'
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex items-start space-x-3 flex-1">
                        <Icon className={`h-6 w-6 ${config.color} mt-1`} />
                        <div className="flex-1">
                          <div className="flex items-center space-x-2 mb-1">
                            <h3 className="text-lg font-semibold text-gray-900">
                              {item.titre_idee}
                            </h3>
                            <Badge variant={STATUT_COLORS[item.statut] || 'gray'}>
                              {item.statut}
                            </Badge>
                          </div>

                          <div className="flex items-center space-x-4 text-sm text-gray-600 mb-2">
                            <span className="flex items-center">
                              <Calendar className="h-4 w-4 mr-1" />
                              {formatDate(item.date_publication_prevue)}
                              {isToday && <span className="ml-2 text-green-600 font-medium">(Aujourd'hui)</span>}
                            </span>
                            <span className="px-2 py-1 bg-gray-100 rounded text-xs">
                              {TYPE_CONTENU_LABELS[item.type_contenu] || item.type_contenu}
                            </span>
                            <span className="px-2 py-1 bg-gray-100 rounded text-xs">
                              {config.label}
                            </span>
                          </div>

                          <p className="text-sm text-gray-700 mb-2">
                            Client: <span className="font-medium">{item.clients.prenom} {item.clients.nom}</span>
                            {item.clients.entreprise && ` - ${item.clients.entreprise}`}
                          </p>

                          {item.contenu_bref && (
                            <p className="text-sm text-gray-600 mt-2 p-3 bg-gray-50 rounded">
                              {item.contenu_bref}
                            </p>
                          )}
                        </div>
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
