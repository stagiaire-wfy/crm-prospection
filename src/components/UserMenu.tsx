import { useEffect, useRef, useState } from 'react';
import { ChevronDown, LogOut, Search, Settings, User } from 'lucide-react';
import { supabase } from '../lib/supabase';
import type { Profile } from '../types/database';
import { roleLabel } from '../contexts/PermissionsContext';

// Menu du compte : avatar + nom, puis profil, paramètres et déconnexion.
export default function UserMenu({ profile, onNavigate, onSearch }: { profile: Profile; onNavigate: (page: string) => void; onSearch: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown); document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, []);

  const name = profile.full_name || profile.email;
  const initials = name.split(/\s+/).map(w => w[0]).filter(Boolean).slice(0, 2).join('').toUpperCase();
  const go = (page: string) => { setOpen(false); onNavigate(page); };
  const item = 'flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50';

  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen(o => !o)} aria-haspopup="menu" aria-expanded={open} className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2 hover:bg-slate-100">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white">{initials}</span>
        <ChevronDown className={`hidden h-3.5 w-3.5 text-slate-400 transition-transform sm:block ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-full z-50 mt-2 w-64 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
          <div className="border-b border-slate-100 px-4 py-3"><p className="truncate text-sm font-semibold text-slate-900">{name}</p><p className="truncate text-xs text-slate-500">{profile.email}</p><span className="mt-1.5 inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">{roleLabel(profile.role)}</span></div>
          <div className="py-1">
            <button role="menuitem" className={item} onClick={() => { setOpen(false); onSearch(); }}><Search className="h-4 w-4 text-slate-400" />Rechercher<kbd className="ml-auto rounded border border-slate-200 px-1.5 text-[10px] text-slate-400">⌘K</kbd></button>
            <button role="menuitem" className={item} onClick={() => go('parametres')}><User className="h-4 w-4 text-slate-400" />Mon profil</button>
            <button role="menuitem" className={item} onClick={() => go('parametres')}><Settings className="h-4 w-4 text-slate-400" />Paramètres</button>
          </div>
          <div className="border-t border-slate-100 py-1"><button role="menuitem" className={`${item} text-slate-600`} onClick={() => void supabase.auth.signOut()}><LogOut className="h-4 w-4 text-slate-400" />Se déconnecter</button></div>
        </div>
      )}
    </div>
  );
}
