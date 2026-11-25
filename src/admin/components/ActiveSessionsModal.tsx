// @ts-nocheck -- code importé de Crm-wfy, typage à nettoyer progressivement
import React, { useEffect, useState } from 'react';
import { X, Monitor, AlertCircle, Loader2 } from 'lucide-react';
import { Button } from './ui/Button';
import { userService } from '../services/user.service';

interface ActiveSessionsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface Session {
  id: string;
  created_at: string;
  user_agent: string;
  ip: string;
  last_active: string;
}

export const ActiveSessionsModal: React.FC<ActiveSessionsModalProps> = ({ isOpen, onClose }) => {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      loadSessions();
    }
  }, [isOpen]);

  const loadSessions = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await userService.getActiveSessions();
      setSessions(data);
    } catch (err: any) {
      setError(err.message || 'Erreur lors du chargement des sessions');
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getBrowserInfo = (userAgent: string) => {
    if (userAgent.includes('Chrome')) return 'Chrome';
    if (userAgent.includes('Firefox')) return 'Firefox';
    if (userAgent.includes('Safari')) return 'Safari';
    if (userAgent.includes('Edge')) return 'Edge';
    return 'Navigateur inconnu';
  };

  const getDeviceInfo = (userAgent: string) => {
    if (userAgent.includes('Mobile')) return 'Mobile';
    if (userAgent.includes('Tablet')) return 'Tablette';
    return 'Ordinateur';
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl shadow-sm w-full max-w-2xl p-6 m-4 max-h-[80vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-semibold text-gray-900 flex items-center">
            <Monitor className="h-5 w-5 mr-2 text-blue-600" />
            Sessions actives
          </h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {loading && (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 text-blue-600 animate-spin" />
          </div>
        )}

        {error && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg flex items-center text-red-800">
            <AlertCircle className="h-5 w-5 mr-2 flex-shrink-0" />
            <p className="text-sm">{error}</p>
          </div>
        )}

        {!loading && !error && (
          <>
            <p className="text-sm text-gray-600 mb-4">
              Vous avez {sessions.length} session{sessions.length > 1 ? 's' : ''} active{sessions.length > 1 ? 's' : ''}.
            </p>

            <div className="space-y-3">
              {sessions.map((session, index) => (
                <div
                  key={session.id}
                  className="p-4 bg-gray-50 rounded-lg border border-gray-200"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-start space-x-3">
                      <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center flex-shrink-0">
                        <Monitor className="h-5 w-5 text-blue-600" />
                      </div>
                      <div>
                        <p className="font-medium text-gray-900">
                          {getBrowserInfo(session.user_agent)} - {getDeviceInfo(session.user_agent)}
                        </p>
                        <p className="text-xs text-gray-500 mt-1">
                          {session.ip === 'Current session' ? 'Session actuelle' : session.ip}
                        </p>
                        <p className="text-xs text-gray-500 mt-1">
                          Dernière activité: {formatDate(session.last_active)}
                        </p>
                      </div>
                    </div>
                    {index === 0 && (
                      <span className="px-2 py-1 bg-green-100 text-green-700 text-xs font-medium rounded">
                        Actuelle
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {sessions.length === 0 && (
              <div className="text-center py-8 text-gray-500">
                <Monitor className="h-12 w-12 mx-auto mb-3 opacity-30" />
                <p>Aucune session active trouvée</p>
              </div>
            )}

            <div className="mt-6 pt-4 border-t border-gray-200">
              <Button onClick={onClose} className="w-full">
                Fermer
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
