import { useEffect, useMemo, useState } from 'react';
import { LogOut } from 'lucide-react';
import { supabase } from '../lib/supabase';
import type { Profile } from '../types/database';
import { useBrand } from '../contexts/BrandContext';
import { HOME, bottomItems, spaceOf, spaces, type NavItem, type SpaceId } from '../navigation';

type SidebarProps = {
  currentPage: string;
  onNavigate: (page: string) => void;
  profile: Profile | null;
  mobileOpen?: boolean;
  onMobileClose?: () => void;
};

export default function Sidebar({ currentPage, onNavigate, profile, mobileOpen = false, onMobileClose }: SidebarProps) {
  const [brandError, setBrandError] = useState('');
  const { brand, brands, switching, switchBrand } = useBrand();
  const isAdmin = profile?.role === 'admin';

  // Espaces visibles selon les droits ; les entrées réservées aux admins sont masquées pour les autres.
  const visible = useMemo(() => spaces
    .filter(s => !s.adminOnly || isAdmin)
    .map(s => ({ ...s, groups: s.groups.map(g => ({ ...g, items: g.items.filter(i => !i.adminOnly || isAdmin) })).filter(g => g.items.length) })), [isAdmin]);

  const [lastSpace, setLastSpace] = useState<SpaceId>(() => (localStorage.getItem('crm-space') as SpaceId) || 'webfityou');
  const current = spaceOf(currentPage)?.id;
  useEffect(() => { if (current) { setLastSpace(current); localStorage.setItem('crm-space', current); } }, [current]);
  const active = visible.find(s => s.id === (current ?? lastSpace)) ?? visible[0];

  const handleBrandChange = async (code: string) => {
    setBrandError('');
    try { await switchBrand(code); } catch (error) { setBrandError(error instanceof Error ? error.message : "Impossible de changer d'espace."); }
  };
  const navigate = (page: string) => { onNavigate(page); onMobileClose?.(); };
  const isActive = (id: string) => currentPage === id || (id.startsWith('adm:') && currentPage.startsWith(id + '/')) || (id === 'contacts' && currentPage === 'contact-detail');

  const row = (item: NavItem, tint: string) => {
    const Icon = item.icon; const on = isActive(item.id);
    return (
      <li key={item.id}>
        <button onClick={() => navigate(item.id)} aria-current={on ? 'page' : undefined} className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-[7px] text-[13.5px] transition-colors ${on ? 'bg-slate-200/70 font-medium text-slate-900' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}>
          <Icon className={`h-4 w-4 flex-shrink-0 ${tint}`} strokeWidth={on ? 2.2 : 1.8} /><span className="truncate">{item.label}</span>
        </button>
      </li>
    );
  };

  return (
    <>
      {mobileOpen && <button type="button" aria-label="Fermer le menu" onClick={onMobileClose} className="fixed inset-0 z-40 bg-black/30 lg:hidden" />}
      <aside className={`fixed left-0 top-0 z-50 flex h-[100dvh] w-64 flex-col border-r border-slate-200 bg-slate-50 transition-transform duration-200 lg:translate-x-0 ${mobileOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex items-center gap-2.5 px-4 pb-3 pt-4">
          <img src={brand.logo_url} alt={brand.name} className="h-7 w-7 flex-shrink-0 rounded-md object-contain" />
          <div className="min-w-0 flex-1">
            {brands.length > 1 ? (
              <select aria-label="Espace de marque" value={brand.code} disabled={switching} onChange={e => void handleBrandChange(e.target.value)} className="w-full cursor-pointer border-0 bg-transparent p-0 text-sm font-semibold text-slate-900 outline-none disabled:opacity-60">
                {brands.map(item => <option key={item.id} value={item.code}>{item.name}</option>)}
              </select>
            ) : <p className="truncate text-sm font-semibold text-slate-900">{brand.name}</p>}
            {brandError && <p className="mt-0.5 text-[10px] font-medium text-red-600">{brandError}</p>}
          </div>
        </div>

        <div className="px-2.5"><ul>{row(HOME, 'text-slate-500')}</ul></div>

        {visible.length > 1 && (
          <div className="mt-3 px-2.5">
            <div role="tablist" aria-label="Espaces" className="grid grid-cols-3 gap-0.5 rounded-lg border border-slate-200 bg-white p-0.5">
              {visible.map(s => {
                const on = active?.id === s.id; const Icon = s.icon;
                return (
                  <button key={s.id} role="tab" aria-selected={on} title={s.hint} onClick={() => { if (!on) navigate(s.groups[0].items[0].id); }} className={`flex flex-col items-center gap-0.5 rounded-md px-1 py-1.5 text-[11px] font-medium transition-colors ${on ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'}`}>
                    <Icon className="h-4 w-4" strokeWidth={on ? 2.2 : 1.8} /><span className="max-w-full truncate">{s.id === 'webfityou' ? brand.name : s.label}</span>
                  </button>
                );
              })}
            </div>
            {active && <p className="mt-2 px-1 text-[11px] leading-snug text-slate-400">{active.id === 'webfityou' ? active.hint.replace('Votre entreprise', `Votre entreprise (${brand.name})`) : active.hint}</p>}
          </div>
        )}

        <nav className="flex-1 space-y-4 overflow-y-auto px-2.5 py-3">
          {active?.groups.map((g, i) => (
            <div key={g.label ?? i}>
              {g.label && <p className="px-2.5 pb-1.5 text-[11px] font-medium text-slate-400">{g.label}</p>}
              <ul className="space-y-0.5">{g.items.map(item => row(item, g.tint))}</ul>
            </div>
          ))}
        </nav>

        <div className="space-y-0.5 border-t border-slate-200 px-2.5 py-3">
          <ul className="space-y-0.5">{bottomItems.map(item => row(item, 'text-slate-500'))}</ul>
          <button onClick={() => void supabase.auth.signOut()} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-[7px] text-[13.5px] text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"><LogOut className="h-4 w-4" />Déconnexion</button>
        </div>
      </aside>
    </>
  );
}
