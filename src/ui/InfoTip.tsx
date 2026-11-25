import { useId, useState } from 'react';
import { Info } from 'lucide-react';

// Pastille (i) : l'explication s'affiche au survol, au focus clavier ou au toucher.
export default function InfoTip({ text, align = 'left' }: { text: string; align?: 'left' | 'right' }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return (
    <span className="relative inline-flex align-middle" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button type="button" aria-label="Plus d'informations" aria-describedby={open ? id : undefined} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} onClick={e => { e.preventDefault(); e.stopPropagation(); setOpen(o => !o); }}
        className="rounded-full text-slate-400 transition-colors hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-300">
        <Info className="h-3.5 w-3.5" />
      </button>
      {open && (
        <span id={id} role="tooltip" className={`absolute top-full z-50 mt-1.5 w-64 rounded-lg bg-slate-900 px-3 py-2 text-left text-xs font-normal leading-relaxed text-white shadow-lg ${align === 'right' ? 'right-0' : 'left-0'}`}>{text}</span>
      )}
    </span>
  );
}
