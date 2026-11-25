import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Edit3, List, Map as MapIcon, MapPin, Plus, Search, Table2, Target, Trash2, Users, X, type LucideIcon } from 'lucide-react';
import PageHeader from '../ui/PageHeader';
import { geocodeAddress, hasAddress, STATUT_COLORS } from '../lib/geocode';
import { CircleMarker, GeoJSON, MapContainer, TileLayer, Tooltip, useMap } from 'react-leaflet';
import type { Feature, GeoJsonObject } from 'geojson';
import type { Layer } from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { supabase } from '../lib/supabase';
import { useBrand } from '../contexts/BrandContext';
import { usePermissions } from '../contexts/PermissionsContext';
import type { Contact, LeadDrawTracking } from '../types/database';

type Country = 'France' | 'Israël';
type DrawStatus = LeadDrawTracking['status'];
type Location = { city: string; region: string; lat: number; lng: number };

const FRANCE_REGIONS = [
  'Auvergne-Rhône-Alpes', 'Bourgogne-Franche-Comté', 'Bretagne', 'Centre-Val de Loire',
  'Corse', 'Grand Est', 'Hauts-de-France', 'Île-de-France', 'Normandie', 'Nouvelle-Aquitaine',
  'Occitanie', 'Pays de la Loire', "Provence-Alpes-Côte d'Azur",
];

const ISRAEL_DISTRICTS = ['Centre', 'Haïfa', 'Jérusalem', 'Nord', 'Sud', 'Tel Aviv'];

const LOCATIONS: Record<Country, Location[]> = {
  France: [
    { city: 'Paris', region: 'Île-de-France', lat: 48.8566, lng: 2.3522 },
    { city: 'Marseille', region: "Provence-Alpes-Côte d'Azur", lat: 43.2965, lng: 5.3698 },
    { city: 'Lyon', region: 'Auvergne-Rhône-Alpes', lat: 45.764, lng: 4.8357 },
    { city: 'Toulouse', region: 'Occitanie', lat: 43.6047, lng: 1.4442 },
    { city: 'Nice', region: "Provence-Alpes-Côte d'Azur", lat: 43.7102, lng: 7.262 },
    { city: 'Nantes', region: 'Pays de la Loire', lat: 47.2184, lng: -1.5536 },
    { city: 'Montpellier', region: 'Occitanie', lat: 43.6108, lng: 3.8767 },
    { city: 'Strasbourg', region: 'Grand Est', lat: 48.5734, lng: 7.7521 },
    { city: 'Bordeaux', region: 'Nouvelle-Aquitaine', lat: 44.8378, lng: -0.5792 },
    { city: 'Lille', region: 'Hauts-de-France', lat: 50.6292, lng: 3.0573 },
    { city: 'Rennes', region: 'Bretagne', lat: 48.1173, lng: -1.6778 },
    { city: 'Rouen', region: 'Normandie', lat: 49.4432, lng: 1.0993 },
    { city: 'Reims', region: 'Grand Est', lat: 49.2583, lng: 4.0317 },
    { city: 'Saint-Étienne', region: 'Auvergne-Rhône-Alpes', lat: 45.4397, lng: 4.3872 },
    { city: 'Toulon', region: "Provence-Alpes-Côte d'Azur", lat: 43.1242, lng: 5.928 },
    { city: 'Grenoble', region: 'Auvergne-Rhône-Alpes', lat: 45.1885, lng: 5.7245 },
    { city: 'Dijon', region: 'Bourgogne-Franche-Comté', lat: 47.322, lng: 5.0415 },
    { city: 'Angers', region: 'Pays de la Loire', lat: 47.4784, lng: -0.5632 },
    { city: 'Nîmes', region: 'Occitanie', lat: 43.8367, lng: 4.3601 },
    { city: 'Clermont-Ferrand', region: 'Auvergne-Rhône-Alpes', lat: 45.7772, lng: 3.087 },
    { city: 'Brest', region: 'Bretagne', lat: 48.3904, lng: -4.4861 },
    { city: 'Tours', region: 'Centre-Val de Loire', lat: 47.3941, lng: 0.6848 },
    { city: 'Amiens', region: 'Hauts-de-France', lat: 49.8941, lng: 2.2958 },
    { city: 'Limoges', region: 'Nouvelle-Aquitaine', lat: 45.8336, lng: 1.2611 },
    { city: 'Ajaccio', region: 'Corse', lat: 41.9192, lng: 8.7386 },
    { city: 'Orléans', region: 'Centre-Val de Loire', lat: 47.903, lng: 1.9093 },
    { city: 'Besançon', region: 'Bourgogne-Franche-Comté', lat: 47.2378, lng: 6.0241 },
  ],
  Israël: [
    { city: 'Jérusalem', region: 'Jérusalem', lat: 31.7683, lng: 35.2137 },
    { city: 'Tel Aviv', region: 'Tel Aviv', lat: 32.0853, lng: 34.7818 },
    { city: 'Haïfa', region: 'Haïfa', lat: 32.794, lng: 34.9896 },
    { city: 'Rishon LeZion', region: 'Centre', lat: 31.973, lng: 34.7925 },
    { city: 'Petah Tikva', region: 'Centre', lat: 32.084, lng: 34.8878 },
    { city: 'Ashdod', region: 'Sud', lat: 31.8044, lng: 34.6553 },
    { city: 'Netanya', region: 'Centre', lat: 32.3215, lng: 34.8532 },
    { city: 'Beer-Sheva', region: 'Sud', lat: 31.252, lng: 34.7915 },
    { city: 'Bnei Brak', region: 'Tel Aviv', lat: 32.0807, lng: 34.8338 },
    { city: 'Holon', region: 'Tel Aviv', lat: 32.0158, lng: 34.7874 },
    { city: 'Ramat Gan', region: 'Tel Aviv', lat: 32.0684, lng: 34.8248 },
    { city: 'Ashkelon', region: 'Sud', lat: 31.6688, lng: 34.5743 },
    { city: 'Rehovot', region: 'Centre', lat: 31.8928, lng: 34.8113 },
    { city: 'Bat Yam', region: 'Tel Aviv', lat: 32.0132, lng: 34.748 },
    { city: 'Kfar Saba', region: 'Centre', lat: 32.175, lng: 34.9069 },
    { city: 'Herzliya', region: 'Tel Aviv', lat: 32.1624, lng: 34.8447 },
    { city: "Ra'anana", region: 'Centre', lat: 32.1848, lng: 34.8713 },
    { city: "Modi'in", region: 'Centre', lat: 31.8969, lng: 35.0104 },
    { city: 'Nazareth', region: 'Nord', lat: 32.6996, lng: 35.3035 },
    { city: 'Eilat', region: 'Sud', lat: 29.5577, lng: 34.9519 },
  ],
};

const STATUS: Record<DrawStatus, { label: string; style: string }> = {
  todo: { label: 'À prospecter', style: 'bg-slate-100 text-slate-600' },
  in_progress: { label: 'En cours', style: 'bg-amber-50 text-amber-700' },
  filled: { label: 'Terminée', style: 'bg-emerald-50 text-emerald-700' },
};

const FRANCE_GEOJSON = '/geodata/france-regions.geojson';
const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const today = () => new Date().toISOString().slice(0, 10);

const emptyForm = (country: Country) => ({
  country, region: '', city: '', sector: '', status: 'in_progress' as DrawStatus,
  prospects_found: 0, searched_on: today(), notes: '',
});

function FlyToCity({ city, rows }: { city: string; rows: { city: string; lat: number | null; lng: number | null }[] }) {
  const map = useMap();
  useEffect(() => {
    const row = rows.find(r => r.city === city);
    if (row?.lat != null && row.lng != null) map.flyTo([row.lat, row.lng], 11, { duration: 0.7 });
  }, [city]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

export default function SuiviProspection() {
  const { brand } = useBrand();
  const { canAdd, canModify, canDelete } = usePermissions();
  const [country, setCountry] = useState<Country>('France');
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [draws, setDraws] = useState<LeadDrawTracking[]>([]);
  const [profiles, setProfiles] = useState<Record<string, string>>({});
  const [regionsGeoJson, setRegionsGeoJson] = useState<GeoJsonObject | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<LeadDrawTracking | null>(null);
  const [form, setForm] = useState(emptyForm('France'));
  const [search, setSearch] = useState('');
  const [sectorFilter, setSectorFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<DrawStatus | ''>('');
  const [activeCity, setActiveCity] = useState('');
  const [view, setView] = useState<'carte' | 'villes' | 'historique'>('carte');
  const [locating, setLocating] = useState(false);
  const [progress, setProgress] = useState(0);

  const availableCountries: Country[] = brand.code === 'epiderme_ai' ? ['France', 'Israël'] : ['France'];

  useEffect(() => {
    if (brand.code !== 'epiderme_ai' && country !== 'France') setCountry('France');
  }, [brand.code, country]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    Promise.all([
      supabase.from('contacts').select('*').eq('brand_id', brand.id).eq('pays', country).order('ville'),
      supabase.from('lead_draw_tracking').select('*').eq('brand_id', brand.id).eq('country', country).order('searched_on', { ascending: false }),
      supabase.from('profiles').select('id, full_name, email'),
    ]).then(([contactResult, drawResult, profileResult]) => {
      if (cancelled) return;
      if (contactResult.error) setError(contactResult.error.message);
      if (drawResult.error) setError(drawResult.error.message);
      setContacts((contactResult.data || []) as Contact[]);
      setDraws((drawResult.data || []) as LeadDrawTracking[]);
      setProfiles(Object.fromEntries((profileResult.data || []).map(profile => [profile.id, profile.full_name || profile.email])));
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, [brand.id, country]);

  useEffect(() => {
    if (country !== 'France' || regionsGeoJson) return;
    fetch(FRANCE_GEOJSON).then(response => response.ok ? response.json() : Promise.reject(new Error('Contours indisponibles')))
      .then(data => setRegionsGeoJson(data as GeoJsonObject)).catch(() => undefined);
  }, [country, regionsGeoJson]);

  const catalogByCity = useMemo(() => new Map(LOCATIONS[country].map(location => [normalize(location.city), location])), [country]);
  const sectors = useMemo(() => Array.from(new Set([
    ...contacts.map(contact => contact.secteur_activite), ...draws.map(draw => draw.sector),
  ].filter(Boolean))).sort((a, b) => a.localeCompare(b, 'fr')), [contacts, draws]);
  const sectorStats = useMemo(() => sectors.map(sector => ({
    sector,
    count: contacts.filter(contact => contact.secteur_activite === sector).length,
  })), [contacts, sectors]);

  const contactCount = (city: string, sector?: string) => contacts.filter(contact =>
    normalize(contact.ville || '') === normalize(city) && (!sector || contact.secteur_activite === sector)
  ).length;

  const cityRows = useMemo(() => {
    const rows = new Map<string, {
      city: string; region: string; lat: number | null; lng: number | null; contacts: number;
      manual: number; sectors: Map<string, number>; statuses: DrawStatus[]; lastDate: string;
    }>();
    const ensure = (city: string, region = '') => {
      const key = normalize(city);
      const catalog = catalogByCity.get(key);
      if (!rows.has(key)) rows.set(key, {
        city: catalog?.city || city, region: catalog?.region || region || 'Région à compléter',
        lat: catalog?.lat ?? null, lng: catalog?.lng ?? null, contacts: 0, manual: 0,
        sectors: new Map(), statuses: [], lastDate: '',
      });
      return rows.get(key)!;
    };
    contacts.forEach(contact => {
      if (!contact.ville?.trim() || (sectorFilter && contact.secteur_activite !== sectorFilter)) return;
      const row = ensure(contact.ville);
      row.contacts += 1;
      if (contact.secteur_activite) row.sectors.set(contact.secteur_activite, (row.sectors.get(contact.secteur_activite) || 0) + 1);
      if (contact.latitude != null && contact.longitude != null && !catalogByCity.has(normalize(contact.ville))) {
        row.lat = contact.latitude; row.lng = contact.longitude;
      }
    });
    draws.forEach(draw => {
      if (sectorFilter && draw.sector !== sectorFilter) return;
      const row = ensure(draw.city, draw.region);
      row.manual += draw.prospects_found;
      row.statuses.push(draw.status);
      if (!row.lastDate || draw.searched_on > row.lastDate) row.lastDate = draw.searched_on;
    });
    return Array.from(rows.values()).map(row => ({
      ...row,
      status: row.statuses.includes('filled') ? 'filled' as const : row.statuses.includes('in_progress') ? 'in_progress' as const : 'todo' as const,
      sectorLabel: Array.from(row.sectors.entries()).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name, count]) => `${name} (${count})`).join(', ') || '—',
    })).filter(row => {
      const matchesSearch = !search || normalize(`${row.city}${row.region}`).includes(normalize(search));
      const matchesStatus = !statusFilter || row.status === statusFilter;
      const matchesCity = !activeCity || normalize(row.city) === normalize(activeCity);
      return matchesSearch && matchesStatus && matchesCity;
    }).sort((a, b) => a.region.localeCompare(b.region, 'fr') || b.contacts - a.contacts || a.city.localeCompare(b.city, 'fr'));
  }, [contacts, draws, catalogByCity, search, sectorFilter, statusFilter, activeCity]);

  const filteredDraws = useMemo(() => draws.filter(draw => {
    const matchesSearch = !search || normalize(`${draw.city}${draw.region}${draw.sector}${draw.notes}`).includes(normalize(search));
    return matchesSearch && (!sectorFilter || draw.sector === sectorFilter) && (!statusFilter || draw.status === statusFilter)
      && (!activeCity || normalize(draw.city) === normalize(activeCity));
  }), [draws, search, sectorFilter, statusFilter, activeCity]);

  const filledCities = new Set(draws.filter(draw => draw.status === 'filled').map(draw => normalize(draw.city))).size;
  const coveredCities = new Set(draws.map(draw => normalize(draw.city))).size;

  const openCreate = () => {
    setEditing(null); setForm(emptyForm(country)); setShowForm(true); setMessage('');
  };
  const openEdit = (draw: LeadDrawTracking) => {
    setEditing(draw);
    setForm({ country: draw.country, region: draw.region, city: draw.city, sector: draw.sector, status: draw.status, prospects_found: draw.prospects_found, searched_on: draw.searched_on, notes: draw.notes });
    setShowForm(true); setMessage('');
  };
  const updateCity = (city: string) => {
    const location = catalogByCity.get(normalize(city));
    setForm(current => ({ ...current, city, region: location?.region || current.region }));
  };

  const saveDraw = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true); setError('');
    const payload = { ...form, city: form.city.trim(), region: form.region.trim(), sector: form.sector.trim(), notes: form.notes.trim(), brand_id: brand.id };
    try {
      const result = editing
        ? await supabase.from('lead_draw_tracking').update(payload).eq('id', editing.id).select('*').single()
        : await supabase.from('lead_draw_tracking').insert([payload]).select('*').single();
      if (result.error) throw result.error;
      const saved = result.data as LeadDrawTracking;
      setDraws(current => editing ? current.map(draw => draw.id === saved.id ? saved : draw) : [saved, ...current]);
      setShowForm(false); setEditing(null); setMessage(editing ? 'Zone mise à jour.' : 'Zone ajoutée au suivi.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Enregistrement impossible.');
    } finally { setSaving(false); }
  };

  const deleteDraw = async (draw: LeadDrawTracking) => {
    if (!confirm(`Supprimer la zone ${draw.city} · ${draw.sector || 'tous secteurs'} ?`)) return;
    const { error: deleteError } = await supabase.from('lead_draw_tracking').delete().eq('id', draw.id);
    if (deleteError) setError(deleteError.message);
    else setDraws(current => current.filter(item => item.id !== draw.id));
  };

  const mapCenter: [number, number] = country === 'France' ? [46.6, 2.2] : [31.55, 34.9];
  const regionOptions = country === 'France' ? FRANCE_REGIONS : ISRAEL_DISTRICTS;

  const located = contacts.filter(c => c.latitude != null && c.longitude != null && (!sectorFilter || c.secteur_activite === sectorFilter));
  const missing = contacts.filter(c => (c.latitude == null || c.longitude == null) && hasAddress(c));
  const locateAll = async () => {
    if (locating) return;
    setLocating(true); setProgress(0);
    for (let i = 0; i < missing.length; i++) {
      const coords = await geocodeAddress(missing[i]);
      if (coords) {
        await supabase.from('contacts').update(coords).eq('id', missing[i].id);
        setContacts(current => current.map(c => (c.id === missing[i].id ? { ...c, ...coords } : c)));
      }
      setProgress(Math.round(((i + 1) / missing.length) * 100));
      await new Promise(resolve => setTimeout(resolve, 1100));
    }
    setLocating(false); setProgress(0);
  };
  const hasFilter = Boolean(search || sectorFilter || statusFilter || activeCity);
  const resetFilters = () => { setSearch(''); setSectorFilter(''); setStatusFilter(''); setActiveCity(''); };
  const fmt = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('fr-FR');
  const pill = (status: DrawStatus) => <span className={`inline-flex whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium ${STATUS[status].style}`}>{STATUS[status].label}</span>;
  const th = 'px-5 py-2.5 text-xs font-medium text-slate-500';
  const kpis: { label: string; value: number; icon: LucideIcon; chip: string }[] = [
    { label: 'Prospects dans le CRM', value: contacts.length, icon: Users, chip: 'bg-blue-50 text-blue-600' },
    { label: 'Villes suivies', value: coveredCities, icon: MapPin, chip: 'bg-violet-50 text-violet-600' },
    { label: 'Villes terminées', value: filledCities, icon: CheckCircle2, chip: 'bg-emerald-50 text-emerald-600' },
    { label: 'Secteurs', value: new Set(contacts.map(c => c.secteur_activite).filter(Boolean)).size, icon: Target, chip: 'bg-amber-50 text-amber-600' },
  ];
  const tabs: { id: typeof view; label: string; icon: LucideIcon }[] = [
    { id: 'carte', label: 'Carte', icon: MapIcon },
    { id: 'villes', label: 'Par ville', icon: Table2 },
    { id: 'historique', label: 'Historique', icon: List },
  ];
  const control = 'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-200';

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="Zones de prospection"
        subtitle={`Où et dans quels secteurs vous avez cherché des prospects pour ${brand.name}.`}
        actions={<>
          {availableCountries.length > 1 && <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-sm">
            {availableCountries.map(item => <button key={item} onClick={() => { setCountry(item); resetFilters(); }} className={`rounded-md px-3 py-1.5 font-medium ${country === item ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900'}`}>{item}</button>)}
          </div>}
          {canAdd && <button onClick={openCreate} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800"><Plus className="h-4 w-4" />Nouvelle zone</button>}
        </>}
      />

      {error && <div className="mb-4 rounded-lg bg-red-50 px-4 py-2.5 text-sm text-red-700">{error}</div>}
      {message && <div className="mb-4 rounded-lg bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700">{message}</div>}

      <div className="mb-5 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 lg:grid-cols-4">
        {kpis.map(k => <div key={k.label} className="bg-white p-4">
          <div className="flex items-center gap-2 text-xs text-slate-500"><span className={`flex h-6 w-6 items-center justify-center rounded-md ${k.chip}`}><k.icon className="h-3.5 w-3.5" /></span>{k.label}</div>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{k.value}</p>
        </div>)}
      </div>

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="inline-flex self-start rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-sm">
          {tabs.map(t => <button key={t.id} onClick={() => setView(t.id)} className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 font-medium ${view === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900'}`}><t.icon className="h-3.5 w-3.5" />{t.label}</button>)}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Ville, région…" className={`${control} w-44 pl-9`} /></div>
          <select value={sectorFilter} onChange={e => setSectorFilter(e.target.value)} className={control}><option value="">Tous les secteurs</option>{sectorStats.map(i => <option key={i.sector} value={i.sector}>{i.sector} ({i.count})</option>)}</select>
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-sm">
            {([['', 'Toutes'], ['todo', 'À prospecter'], ['in_progress', 'En cours'], ['filled', 'Terminées']] as [DrawStatus | '', string][]).map(([v, l]) => <button key={v} onClick={() => setStatusFilter(v)} className={`rounded-md px-3 py-1.5 font-medium transition-colors ${statusFilter === v ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900'}`}>{l}</button>)}
          </div>
          {hasFilter && <button onClick={resetFilters} className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-900"><X className="h-3.5 w-3.5" />Effacer</button>}
        </div>
      </div>

      {view === 'carte' && <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="relative h-[560px] w-full bg-slate-100">
            <MapContainer key={country} center={mapCenter} zoom={country === 'France' ? 5 : 7} scrollWheelZoom className="h-full w-full">
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
                maxZoom={19}
              />
              {country === 'France' && regionsGeoJson && <GeoJSON data={regionsGeoJson} style={() => ({ color: '#cbd5e1', weight: 1, fillColor: '#f1f5f9', fillOpacity: 0.35 })} onEachFeature={(feature: Feature, layer: Layer) => layer.bindTooltip(String(feature.properties?.nom || 'Région'))} />}
              <FlyToCity city={activeCity} rows={cityRows} />
              {located.map(c => <CircleMarker key={c.id} center={[c.latitude!, c.longitude!]} radius={6} pathOptions={{ color: '#ffffff', weight: 1.5, fillColor: STATUT_COLORS[c.statut] ?? '#64748b', fillOpacity: 0.95 }} eventHandlers={{ click: () => setActiveCity(c.ville || '') }}><Tooltip><strong>{c.entreprise || `${c.prenom} ${c.nom}`}</strong><br />{[c.adresse, c.code_postal, c.ville].filter(Boolean).join(', ')}<br />{c.statut}{c.secteur_activite ? ` · ${c.secteur_activite}` : ''}</Tooltip></CircleMarker>)}
            </MapContainer>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-200 px-4 py-2.5 text-xs text-slate-500">
            {Object.entries(STATUT_COLORS).map(([label, color]) => <span key={label} className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: color }} />{label}</span>)}
            <span className="text-slate-400">{located.length} point{located.length > 1 ? 's' : ''} sur la carte</span>
            {missing.length > 0 && <button onClick={() => void locateAll()} disabled={locating} className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60">{locating ? `Localisation… ${progress}%` : `Localiser ${missing.length} adresse${missing.length > 1 ? 's' : ''}`}</button>}
          </div>
        </div>
        <div className="flex max-h-[580px] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-4 py-3"><h2 className="text-sm font-semibold text-slate-900">Villes</h2><p className="text-xs text-slate-500">Cliquez pour isoler une ville.</p></div>
          <ul className="flex-1 divide-y divide-slate-100 overflow-y-auto">
            {cityRows.map(row => <li key={row.city}><button onClick={() => setActiveCity(activeCity && normalize(activeCity) === normalize(row.city) ? '' : row.city)} className={`flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-slate-50 ${activeCity && normalize(activeCity) === normalize(row.city) ? 'bg-slate-50' : ''}`}>
              <span className="min-w-0"><span className="block truncate text-sm font-medium text-slate-900">{row.city}</span><span className="block truncate text-xs text-slate-400">{row.region}</span></span>
              <span className="flex flex-shrink-0 items-center gap-2"><span className="hidden h-1 w-10 overflow-hidden rounded-full bg-slate-100 sm:block"><span className="block h-full rounded-full bg-slate-900" style={{ width: `${Math.min(100, (row.contacts / Math.max(1, ...cityRows.map(r => r.contacts))) * 100)}%` }} /></span><span className="w-6 text-right text-sm tabular-nums text-slate-700">{row.contacts}</span>{pill(row.status)}</span>
            </button></li>)}
            {!loading && cityRows.length === 0 && <li className="px-4 py-10 text-center text-sm text-slate-400">Aucune ville ne correspond.</li>}
          </ul>
        </div>
      </div>}

      {view === 'villes' && <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto"><table className="w-full min-w-[800px] text-left text-sm">
          <thead className="bg-slate-50"><tr><th className={th}>Ville</th><th className={th}>Région</th><th className={`${th} text-right`}>Prospects CRM</th><th className={`${th} text-right`}>Trouvés à la recherche</th><th className={th}>Secteurs principaux</th><th className={th}>Dernière recherche</th><th className={th}>Statut</th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {cityRows.map(row => <tr key={row.city} className="hover:bg-slate-50">
              <td className="px-5 py-3 font-medium text-slate-900">{row.city}</td><td className="px-5 py-3 text-slate-500">{row.region}</td>
              <td className="px-5 py-3 text-right tabular-nums">{row.contacts}</td><td className="px-5 py-3 text-right tabular-nums text-slate-500">{row.manual}</td>
              <td className="max-w-xs truncate px-5 py-3 text-slate-500" title={row.sectorLabel}>{row.sectorLabel}</td>
              <td className="px-5 py-3 text-slate-500">{row.lastDate ? fmt(row.lastDate) : '—'}</td><td className="px-5 py-3">{pill(row.status)}</td>
            </tr>)}
            {!loading && cityRows.length === 0 && <tr><td colSpan={7} className="px-5 py-12 text-center text-slate-400">Aucune ville ne correspond aux filtres.</td></tr>}
          </tbody>
        </table></div>
      </section>}

      {view === 'historique' && <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm">
          <thead className="bg-slate-50"><tr><th className={th}>Date</th><th className={th}>Ville</th><th className={th}>Secteur</th><th className={`${th} text-right`}>Trouvés</th><th className={`${th} text-right`}>Dans le CRM</th><th className={th}>Statut</th><th className={th}>Ajouté par</th><th className={th}>Notes</th><th className={th}></th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {filteredDraws.map(draw => <tr key={draw.id} className="hover:bg-slate-50">
              <td className="px-5 py-3 text-slate-500">{fmt(draw.searched_on)}</td>
              <td className="px-5 py-3"><span className="block font-medium text-slate-900">{draw.city}</span><span className="block text-xs text-slate-400">{draw.region}</span></td>
              <td className="px-5 py-3 text-slate-600">{draw.sector || 'Tous secteurs'}</td>
              <td className="px-5 py-3 text-right tabular-nums">{draw.prospects_found}</td><td className="px-5 py-3 text-right tabular-nums">{contactCount(draw.city, draw.sector)}</td>
              <td className="px-5 py-3">{pill(draw.status)}</td>
              <td className="px-5 py-3 text-slate-500">{draw.created_by ? profiles[draw.created_by] || 'Utilisateur' : '—'}</td>
              <td className="max-w-[220px] truncate px-5 py-3 text-slate-500" title={draw.notes}>{draw.notes || '—'}</td>
              <td className="px-5 py-3"><div className="flex justify-end gap-1">
                {canModify && <button onClick={() => openEdit(draw)} className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-900" title="Modifier"><Edit3 className="h-3.5 w-3.5" /></button>}
                {canDelete && <button onClick={() => void deleteDraw(draw)} className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600" title="Supprimer"><Trash2 className="h-3.5 w-3.5" /></button>}
              </div></td>
            </tr>)}
            {!loading && filteredDraws.length === 0 && <tr><td colSpan={9} className="px-5 py-12 text-center text-slate-400">Aucune zone enregistrée. Ajoutez votre première zone avec « Nouvelle zone ».</td></tr>}
          </tbody>
        </table></div>
      </section>}

      {showForm && <div className="fixed inset-0 z-[1200] flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"><div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-2xl bg-white shadow-sm sm:rounded-xl"><div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white px-4 py-4 sm:px-6"><div><h2 className="font-semibold text-slate-900">{editing ? 'Modifier la zone' : 'Ajouter une zone'}</h2><p className="text-xs text-slate-500">{brand.name} · {country}</p></div><button onClick={() => setShowForm(false)} className="rounded-lg p-2 hover:bg-slate-100"><X className="h-5 w-5" /></button></div><form onSubmit={saveDraw} className="space-y-4 p-4 sm:p-6"><div className="grid grid-cols-1 gap-4 sm:grid-cols-2"><label className="text-xs font-semibold text-slate-500">Région / District<select required value={form.region} onChange={event => setForm({ ...form, region: event.target.value })} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal normal-case text-slate-800 outline-none focus:ring-2 focus:ring-blue-500"><option value="">Choisir...</option>{regionOptions.map(region => <option key={region}>{region}</option>)}</select></label><label className="text-xs font-semibold text-slate-500">Ville<input required list="tracking-city-options" value={form.city} onChange={event => updateCity(event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal normal-case text-slate-800 outline-none focus:ring-2 focus:ring-blue-500" placeholder="Ex : Paris" /><datalist id="tracking-city-options">{LOCATIONS[country].map(location => <option key={location.city} value={location.city} />)}</datalist></label><label className="text-xs font-semibold text-slate-500">Secteur<input required list="tracking-sector-options" value={form.sector} onChange={event => setForm({ ...form, sector: event.target.value })} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal normal-case text-slate-800 outline-none focus:ring-2 focus:ring-blue-500" placeholder="Ex : Dermatologue" /><datalist id="tracking-sector-options">{sectors.map(sector => <option key={sector} value={sector} />)}</datalist></label><label className="text-xs font-semibold text-slate-500">Avancement<select value={form.status} onChange={event => setForm({ ...form, status: event.target.value as DrawStatus })} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal normal-case text-slate-800 outline-none focus:ring-2 focus:ring-blue-500">{Object.entries(STATUS).map(([value, item]) => <option key={value} value={value}>{item.label}</option>)}</select></label><label className="text-xs font-semibold text-slate-500">Prospects trouvés<input min="0" type="number" value={form.prospects_found} onChange={event => setForm({ ...form, prospects_found: Number(event.target.value) })} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal text-slate-800 outline-none focus:ring-2 focus:ring-blue-500" /></label><label className="text-xs font-semibold text-slate-500">Date de la recherche<input required type="date" value={form.searched_on} onChange={event => setForm({ ...form, searched_on: event.target.value })} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal text-slate-800 outline-none focus:ring-2 focus:ring-blue-500" /></label></div><label className="block text-xs font-semibold text-slate-500">Notes<textarea rows={3} value={form.notes} onChange={event => setForm({ ...form, notes: event.target.value })} className="mt-1.5 w-full resize-none rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal normal-case text-slate-800 outline-none focus:ring-2 focus:ring-blue-500" placeholder="Source, mots-clés, page atteinte, observations..." /></label><div className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-500">Le CRM compte actuellement <strong className="text-slate-800">{form.city ? contactCount(form.city, form.sector) : 0}</strong> prospect(s) correspondant à cette ville et ce secteur.</div><div className="flex justify-end gap-2 border-t border-slate-100 pt-4"><button type="button" onClick={() => setShowForm(false)} className="rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100">Annuler</button><button disabled={saving} className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50">{saving ? 'Enregistrement...' : editing ? 'Mettre à jour' : 'Ajouter au suivi'}</button></div></form></div></div>}
    </div>
  );
}
