// Géocodage des adresses de prospects via Nominatim (OpenStreetMap). Limite : 1 requête par seconde.
type Addressable = { adresse?: string | null; code_postal?: string | null; ville?: string | null; pays?: string | null };
export type Coords = { latitude: number; longitude: number };

export const hasAddress = (c: Addressable) => Boolean((c.adresse || c.ville || '').trim());

export async function geocodeAddress(contact: Addressable): Promise<Coords | null> {
  const query = [contact.adresse, contact.code_postal, contact.ville, contact.pays].filter(Boolean).join(', ');
  if (!query.trim()) return null;
  try {
    const response = await fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&limit=1`, { headers: { 'Accept-Language': 'fr' } });
    const data = await response.json();
    if (data?.[0]) return { latitude: parseFloat(data[0].lat), longitude: parseFloat(data[0].lon) };
  } catch { /* adresse introuvable ou service indisponible */ }
  return null;
}

export const STATUT_COLORS: Record<string, string> = { Nouveau: '#3d55e0', 'En cours': '#f59e0b', Converti: '#10b981', Perdu: '#ef4444' };
