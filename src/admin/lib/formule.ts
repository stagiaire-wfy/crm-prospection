// Deux sortes de clients : « récurrent » (abonnement actif, accompagnement complet)
// et « one-shot » (client signé sans abonnement : création seule).
import { supabase } from '../../lib/supabase';

export type Recurring = { montant: number; depuis: string }; // montant mensuel HT en centimes
export type Formule = 'recurrent' | 'oneshot' | null; // null : pas encore client

export const offerName = (brandCode?: string) => (brandCode === 'webfityou' ? 'WebFitYou One' : 'Abonnement');
export const formuleOf = (statut: string, sub: Recurring | undefined): Formule => (sub ? 'recurrent' : statut === 'client' ? 'oneshot' : null);

/** Abonnements en cours, regroupés par client. */
export async function loadRecurring(clientId?: string): Promise<Map<string, Recurring>> {
  const today = new Date().toISOString().slice(0, 10);
  let query = supabase.from('abonnements').select('client_id, montant_ht, date_debut, date_fin').eq('statut', 'actif');
  if (clientId) query = query.eq('client_id', clientId);
  const { data, error } = await query;
  if (error) throw error;
  const map = new Map<string, Recurring>();
  for (const a of data ?? []) {
    if (a.date_fin && a.date_fin < today) continue;
    const cur = map.get(a.client_id);
    map.set(a.client_id, { montant: (cur?.montant ?? 0) + a.montant_ht, depuis: cur && cur.depuis < a.date_debut ? cur.depuis : a.date_debut });
  }
  return map;
}

export async function activateRecurring(clientId: string, offer: string, montantCents: number, dateDebut: string) {
  const found = await supabase.from('produits').select('id').eq('nom', offer).limit(1).maybeSingle();
  if (found.error) throw found.error;
  let produitId = found.data?.id;
  if (!produitId) {
    const created = await supabase.from('produits').insert([{ nom: offer, type: 'abonnement', prix_ht: montantCents }]).select('id').single();
    if (created.error) throw created.error;
    produitId = created.data.id;
  }
  const sub = await supabase.from('abonnements').insert([{ client_id: clientId, produit_id: produitId, montant_ht: montantCents, date_debut: dateDebut, statut: 'actif' }]);
  if (sub.error) throw sub.error;
  const client = await supabase.from('clients').update({ statut: 'client' }).eq('id', clientId);
  if (client.error) throw client.error;
}
