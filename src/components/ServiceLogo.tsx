import { useState } from 'react';
import { KeyRound } from 'lucide-react';
import { SERVICES, type Service } from '../lib/services';

const SIZES = { sm: ['h-7 w-7', 'h-4 w-4'], md: ['h-9 w-9', 'h-5 w-5'] } as const;

/** Logo d'un service dans une petite tuile ; initiales ou clé quand il n'y a pas de logo. */
export function ServiceLogo({ service, label, size = 'md' }: { service: Service | null; label?: string; size?: keyof typeof SIZES }) {
  const [box, glyph] = SIZES[size];
  const initials = (label ?? '').trim().slice(0, 2);
  return (
    <span title={service?.name ?? label} className={`flex ${box} flex-shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white`}>
      {service?.icon ? <svg viewBox="0 0 24 24" className={glyph} fill={`#${service.icon.hex}`} aria-hidden="true"><path d={service.icon.path} /></svg>
        : service?.src ? <img src={service.src} alt="" className={glyph} />
        : service?.text ? <span className="text-[11px] font-bold" style={{ color: service.color }} aria-hidden="true">{service.text}</span>
        : initials ? <span className="text-[11px] font-semibold uppercase text-slate-500" aria-hidden="true">{initials}</span>
        : <KeyRound className={`${glyph} text-slate-400`} />}
    </span>
  );
}

/** Grille de logos avec recherche : un clic choisit le service. */
export function ServicePicker({ selected, onPick }: { selected: Service | null; onPick: (s: Service) => void }) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const list = q ? SERVICES.filter(s => [s.name, ...s.keywords].some(k => k.toLowerCase().includes(q))) : SERVICES;
  return (
    <div className="rounded-lg border border-slate-200 p-2">
      <input value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (list[0]) onPick(list[0]); } }} aria-label="Chercher un service" placeholder="Chercher un service : Netlify, Claude, Google Ads…" className="mb-2 w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-sm placeholder:text-slate-400 focus:border-slate-400 focus:outline-none" />
      <div className="grid max-h-40 grid-cols-4 gap-1 overflow-y-auto sm:grid-cols-5">
        {list.map(s => (
          <button key={s.name} type="button" onClick={() => onPick(s)} aria-pressed={selected?.name === s.name} className={`flex flex-col items-center gap-1 rounded-lg border px-1 py-1.5 ${selected?.name === s.name ? 'border-slate-900 bg-slate-100' : 'border-transparent hover:bg-slate-50'}`}>
            <ServiceLogo service={s} size="sm" />
            <span className="w-full truncate text-center text-[11px] text-slate-600">{s.name}</span>
          </button>
        ))}
        {list.length === 0 && <p className="col-span-full py-3 text-center text-xs text-slate-400">Pas dans la liste : saisissez simplement le nom ci-dessous.</p>}
      </div>
    </div>
  );
}
