import { useEffect, useRef, useState } from 'react';
import { Briefcase, Check, ChevronDown, Search, X } from 'lucide-react';

type Props = {
  secteurs: { nom: string; total: number }[];
  value: string;
  onChange: (secteur: string) => void;
};

const normalize = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Bouton « Secteur » : liste déroulante avec recherche, un clic suffit pour filtrer.
export default function SecteurFilter({ secteurs, value, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onMouse = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onMouse);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onMouse); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const visible = secteurs.filter(s => normalize(s.nom).includes(normalize(query.trim())));
  const pick = (secteur: string) => { onChange(secteur); setOpen(false); };

  return (
    <div className="relative" ref={ref}>
      <div className={`flex items-center rounded-lg border bg-white text-sm font-medium transition-colors ${value || open ? 'border-slate-900 text-slate-900' : 'border-slate-300 text-slate-700 hover:bg-slate-50'}`}>
        <button type="button" onClick={() => { setQuery(''); setOpen(o => !o); }} aria-expanded={open} className="inline-flex items-center gap-1.5 py-2 pl-3.5 pr-2.5">
          <Briefcase className="h-4 w-4" />
          <span className="max-w-52 truncate">{value || 'Secteur'}</span>
          {!value && <ChevronDown className="h-3.5 w-3.5 text-slate-400" />}
        </button>
        {value && (
          <button type="button" onClick={() => pick('')} aria-label="Retirer le filtre secteur" className="mr-1.5 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-900">
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {open && (
        <div className="absolute left-0 top-full z-50 mt-1.5 w-72 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
          <div className="relative border-b border-slate-100">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input autoFocus type="text" value={query} onChange={e => setQuery(e.target.value)} placeholder="Chercher un secteur…"
              onKeyDown={e => { if (e.key === 'Enter' && visible.length) pick(visible[0].nom); }}
              className="w-full py-2.5 pl-9 pr-3 text-sm outline-none placeholder:text-slate-400" />
          </div>
          <ul className="max-h-80 overflow-y-auto p-1">
            {!query && (
              <li>
                <button type="button" onClick={() => pick('')} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm text-slate-700 hover:bg-slate-100">
                  <span className="min-w-0 flex-1">Tous les secteurs</span>
                  {!value && <Check className="h-3.5 w-3.5 text-slate-900" />}
                </button>
              </li>
            )}
            {visible.map(s => (
              <li key={s.nom}>
                <button type="button" onClick={() => pick(s.nom)} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm text-slate-700 hover:bg-slate-100">
                  <span className="min-w-0 flex-1 truncate">{s.nom}</span>
                  {value === s.nom && <Check className="h-3.5 w-3.5 flex-shrink-0 text-slate-900" />}
                  <span className="text-xs tabular-nums text-slate-400">{s.total}</span>
                </button>
              </li>
            ))}
            {visible.length === 0 && <li className="px-2.5 py-3 text-center text-sm text-slate-400">Aucun secteur</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
