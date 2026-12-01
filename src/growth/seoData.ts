import { supabase } from '../lib/supabase';
import type { Sheet } from '../lib/xlsx';

export type Snapshot = { id: string; pulled_at: string; period_start: string | null; period_end: string | null; totals: Record<string, number>; sheets?: Sheet[] };

export const callFunction = async <T,>(name: string, body: Record<string, unknown>): Promise<T & { error?: string }> => {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    let detail: { error?: string } = {};
    try { detail = await (error as unknown as { context: Response }).context.json(); } catch { /* corps vide */ }
    return { error: detail.error || 'Le serveur ne répond pas : la fonction est-elle déployée ?' } as T & { error?: string };
  }
  return data;
};

export const listSnapshots = async (kind: 'google_seo' | 'google_genai') => {
  const { data, error } = await supabase.from('seo_snapshots').select('id, pulled_at, period_start, period_end, totals').eq('kind', kind).order('pulled_at', { ascending: false }).limit(200);
  return { snapshots: (data ?? []) as Snapshot[], error: error ? 'La base de données n\'est pas à jour : la migration doit être appliquée.' : '' };
};
export const loadSheets = async (id: string) => {
  const { data } = await supabase.from('seo_snapshots').select('sheets').eq('id', id).maybeSingle();
  return ((data?.sheets ?? []) as Sheet[]);
};

export const sheetNamed = (sheets: Sheet[] | undefined, name: string) => sheets?.find(s => s.name === name);
export const when = (iso: string) => new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
export const dayLabel = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
export const periodDays = (s: Snapshot) => s.period_start && s.period_end ? Math.round((new Date(s.period_end).getTime() - new Date(s.period_start).getTime()) / 86_400_000) + 1 : 0;
