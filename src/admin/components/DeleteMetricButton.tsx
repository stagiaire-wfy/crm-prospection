// @ts-nocheck -- code importé de Crm-wfy, typage à nettoyer progressivement
import React from 'react';
import { Trash2 } from 'lucide-react';
import { supabase } from '../lib/supabase';

// Icône poubelle d'un relevé (SEO, réseaux sociaux…) : demande confirmation puis supprime la ligne.
export const DeleteMetricButton: React.FC<{ table: 'seo_metrics' | 'social_metrics'; id: string; label: string; onDeleted: () => void; className?: string }> = ({ table, id, label, onDeleted, className = '' }) => {
  const remove = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm(`Supprimer ce relevé (${label}) ?\n\nCette action est définitive.`)) return;
    const { error } = await supabase.from(table).delete().eq('id', id);
    if (error) { alert(`Suppression impossible : ${error.message}`); return; }
    onDeleted();
  };
  return (
    <button type="button" onClick={remove} title="Supprimer ce relevé" aria-label={`Supprimer le relevé ${label}`} className={`rounded-lg p-2 text-slate-300 hover:bg-red-50 hover:text-red-600 ${className}`}>
      <Trash2 className="h-4 w-4" />
    </button>
  );
};
