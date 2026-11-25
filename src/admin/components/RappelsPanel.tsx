// @ts-nocheck -- code importé de Crm-wfy, typage à nettoyer progressivement
import React, { useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { Bell, Plus, Trash2, CheckCircle2, X, Clock } from 'lucide-react';
import { formatDate } from '../utils/format';

interface Rappel {
  id: string;
  delai_jours: number;
  reference_date: string;
  due_date: string;
  statut: 'en_attente' | 'fait' | 'ignore';
  note: string;
}

interface RappelsPanelProps {
  documentId: string;
  typeDocument: 'devis' | 'contrat';
  clientId: string;
  referenceDate: string | null;
  rappels: Rappel[];
  onUpdate: () => void;
}

const DELAIS_PRESETS = [2, 5, 7, 10, 14, 21, 30];

function daysFromNow(date: string): number {
  return Math.ceil((new Date(date).getTime() - Date.now()) / 86400000);
}

export const RappelsPanel: React.FC<RappelsPanelProps> = ({
  documentId, typeDocument, clientId, referenceDate, rappels, onUpdate,
}) => {
  const { user } = useAuth();
  const [adding, setAdding] = useState(false);
  const [delai, setDelai] = useState(5);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const addRappel = async () => {
    if (!user?.id || !referenceDate) return;
    setSaving(true);
    const refDate = new Date(referenceDate);
    const dueDate = new Date(refDate.getTime() + delai * 86400000);
    await supabase.from('rappels').insert([{
      type_document: typeDocument,
      document_id: documentId,
      client_id: clientId,
      delai_jours: delai,
      reference_date: refDate.toISOString(),
      due_date: dueDate.toISOString(),
      note,
      created_by: user.id,
    }]);
    setSaving(false);
    setAdding(false);
    setNote('');
    onUpdate();
  };

  const setStatut = async (id: string, statut: 'fait' | 'ignore') => {
    await supabase.from('rappels').update({ statut }).eq('id', id);
    onUpdate();
  };

  const deleteRappel = async (id: string) => {
    await supabase.from('rappels').delete().eq('id', id);
    onUpdate();
  };

  const pending = rappels.filter(r => r.statut === 'en_attente');
  const done = rappels.filter(r => r.statut !== 'en_attente');

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Bell className="h-4 w-4 text-amber-500" />
          <span className="text-sm font-semibold text-gray-700">
            Rappels de suivi
          </span>
          {pending.length > 0 && (
            <span className="bg-amber-100 text-amber-700 text-xs font-semibold px-2 py-0.5 rounded-full">
              {pending.length}
            </span>
          )}
        </div>
        {!adding && referenceDate && (
          <button
            onClick={() => setAdding(true)}
            className="flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-800 transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            Ajouter
          </button>
        )}
      </div>

      {!referenceDate && (
        <p className="text-xs text-gray-400 italic">
          Enregistrez une date d'envoi pour activer les rappels.
        </p>
      )}

      {adding && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-3">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1.5">
              Relancer après (jours)
            </label>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {DELAIS_PRESETS.map(d => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDelai(d)}
                  className={`px-3 py-1 text-xs font-semibold rounded-lg border transition-colors ${
                    delai === d
                      ? 'bg-amber-500 text-white border-amber-500'
                      : 'bg-white text-gray-600 border-gray-200 hover:border-amber-300'
                  }`}
                >
                  J+{d}
                </button>
              ))}
              <input
                type="number"
                min={1}
                max={365}
                value={delai}
                onChange={e => setDelai(Number(e.target.value))}
                className="w-16 px-2 py-1 text-xs border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-400 text-center"
              />
            </div>
            <p className="text-xs text-gray-500">
              Rappel prévu le{' '}
              <strong>
                {formatDate(new Date(new Date(referenceDate!).getTime() + delai * 86400000).toISOString())}
              </strong>
            </p>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Note (optionnel)</label>
            <input
              type="text"
              value={note}
              onChange={e => setNote(e.target.value)}
              placeholder="Ex: Relancer par téléphone"
              className="w-full px-3 py-2 text-xs border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={addRappel}
              disabled={saving}
              className="flex-1 py-2 text-xs font-semibold bg-amber-500 text-white rounded-lg hover:bg-amber-600 transition-colors disabled:opacity-50"
            >
              {saving ? 'Enregistrement...' : 'Créer le rappel'}
            </button>
            <button
              type="button"
              onClick={() => { setAdding(false); setNote(''); }}
              className="px-3 py-2 text-xs text-gray-500 hover:text-gray-700 border border-gray-200 rounded-lg"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {pending.length > 0 && (
        <div className="space-y-2">
          {pending.map(r => {
            const daysLeft = daysFromNow(r.due_date);
            const overdue = daysLeft < 0;
            const today = daysLeft === 0;
            return (
              <div
                key={r.id}
                className={`flex items-start gap-3 p-3 rounded-xl border text-xs ${
                  overdue ? 'bg-red-50 border-red-200' :
                  today ? 'bg-amber-50 border-amber-300' :
                  'bg-white border-gray-100'
                }`}
              >
                <Clock className={`h-3.5 w-3.5 mt-0.5 shrink-0 ${overdue ? 'text-red-500' : today ? 'text-amber-500' : 'text-gray-400'}`} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className={`font-semibold ${overdue ? 'text-red-700' : today ? 'text-amber-700' : 'text-gray-700'}`}>
                      J+{r.delai_jours}
                    </span>
                    <span className="text-gray-400">·</span>
                    <span className={overdue ? 'text-red-600' : today ? 'text-amber-600' : 'text-gray-500'}>
                      {overdue ? `En retard de ${Math.abs(daysLeft)}j` : today ? "Aujourd'hui" : `Dans ${daysLeft}j`}
                    </span>
                    <span className="text-gray-400">·</span>
                    <span className="text-gray-400">{formatDate(r.due_date)}</span>
                  </div>
                  {r.note && <p className="text-gray-500 mt-0.5 truncate">{r.note}</p>}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => setStatut(r.id, 'fait')}
                    title="Marquer comme fait"
                    className="p-1 text-gray-400 hover:text-green-600 hover:bg-green-50 rounded transition-colors"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => deleteRappel(r.id)}
                    title="Supprimer"
                    className="p-1 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded transition-colors"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {done.length > 0 && (
        <details className="group">
          <summary className="text-xs text-gray-400 cursor-pointer hover:text-gray-600 list-none flex items-center gap-1">
            <span className="transition-transform group-open:rotate-90">›</span>
            {done.length} rappel{done.length > 1 ? 's' : ''} traité{done.length > 1 ? 's' : ''}
          </summary>
          <div className="mt-2 space-y-1.5">
            {done.map(r => (
              <div key={r.id} className="flex items-center gap-2 px-3 py-2 bg-gray-50 rounded-lg text-xs text-gray-400">
                <CheckCircle2 className="h-3 w-3 text-green-400 shrink-0" />
                <span>J+{r.delai_jours} · {formatDate(r.due_date)}</span>
                {r.note && <span className="truncate">· {r.note}</span>}
                <span className={`ml-auto font-medium ${r.statut === 'fait' ? 'text-green-600' : 'text-gray-400'}`}>
                  {r.statut === 'fait' ? 'Fait' : 'Ignoré'}
                </span>
              </div>
            ))}
          </div>
        </details>
      )}

      {rappels.length === 0 && !adding && referenceDate && (
        <p className="text-xs text-gray-400 italic">Aucun rappel configuré.</p>
      )}
    </div>
  );
};
