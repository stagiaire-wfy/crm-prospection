import { useEffect, useRef, useState } from 'react';
import { MapPin, X, Phone, Mail, RotateCcw } from 'lucide-react';
import { CircleMarker, MapContainer, TileLayer, useMap } from 'react-leaflet';
import type { Map as LeafletMap } from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { supabase } from '../lib/supabase';
import { geocodeAddress } from '../lib/geocode';
import type { Contact } from '../types/database';

const DEFAULT_CENTER: [number, number] = [46.603354, 1.888334];
const DEFAULT_ZOOM = 6;

type Props = {
  // Déjà filtrés par la barre de la page (recherche, secteur, filtres).
  contacts: Contact[];
  onContactsUpdated: () => void;
  onOpenContact: (contact: Contact) => void;
};

const positionsOf = (contacts: Contact[]) => contacts
  .filter(c => c.latitude != null && c.longitude != null)
  .map(c => [c.latitude!, c.longitude!] as [number, number]);

function fit(map: LeafletMap, contacts: Contact[]) {
  const positions = positionsOf(contacts);
  if (positions.length === 0) map.setView(DEFAULT_CENTER, DEFAULT_ZOOM);
  else if (positions.length === 1) map.setView(positions[0], 13);
  else map.fitBounds(positions, { padding: [40, 40], maxZoom: 13 });
}

function MapViewport({ contacts }: { contacts: Contact[] }) {
  const map = useMap();
  const viewportKey = contacts.map(c => `${c.id}:${c.latitude}:${c.longitude}`).join('|');
  useEffect(() => { fit(map, contacts); }, [map, viewportKey]);
  return null;
}

const title = (c: Contact) => c.entreprise || [c.prenom, c.nom].filter(Boolean).join(' ') || 'Sans nom';
const subtitle = (c: Contact) => {
  const person = [c.prenom, c.nom].filter(Boolean).join(' ');
  return [c.entreprise && person !== c.entreprise ? person : '', c.ville].filter(Boolean).join(' · ');
};

// Coordonnées cliquables : appeler ou écrire sans ouvrir la fiche.
function Coordinates({ contact }: { contact: Contact }) {
  if (!contact.telephone && !contact.email) return <p className="text-xs text-slate-300">Aucune coordonnée</p>;
  return (
    <div className="space-y-0.5">
      {contact.telephone && (
        <a href={`tel:${contact.telephone}`} onClick={e => e.stopPropagation()} className="flex w-fit max-w-full items-center gap-1.5 text-xs text-slate-600 hover:text-blue-600">
          <Phone className="h-3 w-3 flex-shrink-0 text-slate-400" /><span className="truncate tabular-nums">{contact.telephone}</span>
        </a>
      )}
      {contact.email && (
        <a href={`mailto:${contact.email}`} onClick={e => e.stopPropagation()} title={contact.email} className="flex w-fit max-w-full items-center gap-1.5 text-xs text-slate-600 hover:text-blue-600">
          <Mail className="h-3 w-3 flex-shrink-0 text-slate-400" /><span className="truncate">{contact.email}</span>
        </a>
      )}
    </div>
  );
}

export default function ContactMap({ contacts, onContactsUpdated, onOpenContact }: Props) {
  const mapRef = useRef<LeafletMap | null>(null);
  const [geocoding, setGeocoding] = useState(false);
  const [geocodingProgress, setGeocodingProgress] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mapLoaded, setMapLoaded] = useState(false);

  const located = contacts.filter(c => c.latitude != null && c.longitude != null);
  const missing = contacts.filter(c => c.latitude == null && c.longitude == null && (c.adresse || c.ville));
  const selected = located.find(c => c.id === selectedId) ?? null;

  const flyTo = (contact: Contact) => {
    mapRef.current?.flyTo([contact.latitude!, contact.longitude!], 14, { duration: 0.7 });
    setSelectedId(contact.id);
  };

  const resetView = () => {
    if (mapRef.current) fit(mapRef.current, located);
    setSelectedId(null);
  };

  const geocodeAll = async () => {
    if (geocoding || missing.length === 0) return;
    setGeocoding(true);
    setGeocodingProgress(0);
    for (let i = 0; i < missing.length; i++) {
      const coords = await geocodeAddress(missing[i]);
      if (coords) {
        await supabase.from('contacts').update({ latitude: coords.latitude, longitude: coords.longitude }).eq('id', missing[i].id);
      }
      setGeocodingProgress(Math.round(((i + 1) / missing.length) * 100));
      await new Promise(r => setTimeout(r, 1100));
    }
    setGeocoding(false);
    onContactsUpdated();
  };

  return (
    // « isolate » garde les calques de la carte sous les menus et les panneaux de la page.
    <div className="isolate flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white md:h-[calc(100vh-15rem)] md:min-h-[560px] md:flex-row">
      <div className="flex h-96 w-full flex-shrink-0 flex-col border-b border-slate-200 md:h-full md:w-80 md:border-b-0 md:border-r xl:w-96">
        <div className="flex min-h-11 items-center justify-between gap-2 border-b border-slate-100 px-4 py-2">
          <span className="text-xs font-medium text-slate-500">{located.length} sur la carte</span>
          {missing.length > 0 && (
            <button type="button" onClick={geocodeAll} disabled={geocoding}
              title="Placer sur la carte les contacts qui ont une adresse mais pas encore de position"
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-amber-700 hover:bg-amber-50 disabled:opacity-60">
              <MapPin className="h-3 w-3" />{geocoding ? `Localisation… ${geocodingProgress} %` : `Localiser ${missing.length}`}
            </button>
          )}
        </div>

        <ul className="min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto">
          {located.map(contact => (
            <li key={contact.id} onClick={() => flyTo(contact)}
              className={`cursor-pointer border-l-2 px-4 py-2.5 transition-colors ${selectedId === contact.id ? 'border-slate-900 bg-slate-50' : 'border-transparent hover:bg-slate-50'}`}>
              <button type="button" className="block w-full truncate text-left text-[13px] font-semibold text-slate-900">{title(contact)}</button>
              {subtitle(contact) && <p className="truncate text-xs text-slate-400">{subtitle(contact)}</p>}
              <div className="mt-1"><Coordinates contact={contact} /></div>
            </li>
          ))}
          {located.length === 0 && <li className="px-4 py-10 text-center text-sm text-slate-400">Aucun contact localisé</li>}
        </ul>
      </div>

      <div className="relative min-h-[360px] flex-1">
        <MapContainer
          ref={mapRef}
          center={DEFAULT_CENTER}
          zoom={DEFAULT_ZOOM}
          scrollWheelZoom
          className="h-full min-h-[360px] w-full"
          whenReady={() => setMapLoaded(true)}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            maxZoom={19}
          />
          <MapViewport contacts={located} />
          {located.map(contact => (
            <CircleMarker
              key={contact.id}
              center={[contact.latitude!, contact.longitude!]}
              radius={selectedId === contact.id ? 10 : 7}
              pathOptions={{ color: '#ffffff', weight: 2, fillColor: selectedId === contact.id ? '#0f172a' : '#2563eb', fillOpacity: 1 }}
              eventHandlers={{
                click: () => {
                  setSelectedId(previous => previous === contact.id ? null : contact.id);
                  mapRef.current?.panTo([contact.latitude!, contact.longitude!]);
                },
              }}
            />
          ))}
        </MapContainer>

        {!mapLoaded && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-100">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-blue-600 border-t-transparent" />
          </div>
        )}

        <button type="button" onClick={resetView} title="Réinitialiser la vue" aria-label="Réinitialiser la vue"
          className="absolute right-3 top-3 z-[1000] flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white shadow-sm hover:bg-slate-50">
          <RotateCcw className="h-4 w-4 text-slate-700" />
        </button>

        {selected && (
          <div className="absolute bottom-6 left-4 z-[1000] w-72 max-w-[calc(100%-2rem)] rounded-xl border border-slate-200 bg-white p-3.5 shadow-lg">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900">{title(selected)}</p>
                {subtitle(selected) && <p className="truncate text-xs text-slate-400">{subtitle(selected)}</p>}
              </div>
              <button type="button" onClick={() => setSelectedId(null)} aria-label="Fermer" className="rounded-md p-1 hover:bg-slate-100">
                <X className="h-4 w-4 text-slate-400" />
              </button>
            </div>
            <div className="mt-2 space-y-0.5">
              <Coordinates contact={selected} />
              {(selected.adresse || selected.ville) && (
                <p className="flex items-start gap-1.5 text-xs text-slate-600">
                  <MapPin className="mt-0.5 h-3 w-3 flex-shrink-0 text-slate-400" />
                  {[selected.adresse, selected.code_postal, selected.ville].filter(Boolean).join(', ')}
                </p>
              )}
              {selected.secteur_activite && <p className="text-xs text-slate-400">{selected.secteur_activite} · {selected.statut}</p>}
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5">
              <button type="button" onClick={() => onOpenContact(selected)} className="rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800">Voir la fiche</button>
              {(selected.adresse || selected.ville) && (
                <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([selected.adresse, selected.code_postal, selected.ville, selected.pays].filter(Boolean).join(', '))}`}
                  target="_blank" rel="noopener noreferrer" className="text-xs font-medium text-blue-600 hover:text-blue-700">Ouvrir dans Maps</a>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
