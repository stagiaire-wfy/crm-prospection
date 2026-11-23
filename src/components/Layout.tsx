import { ReactNode, useState } from 'react';
import { Menu } from 'lucide-react';
import Sidebar from './Sidebar';
import NotificationBell from './NotificationBell';
import type { Profile } from '../types/database';
import { roleLabel } from '../contexts/PermissionsContext';
import { formatInTimezone } from '../lib/timezone';

type LayoutProps = {
  currentPage: string;
  onNavigate: (page: string) => void;
  children: ReactNode;
  profile: Profile | null;
};

const PAGE_TITLES: Record<string, string> = {
  dashboard: 'Tableau de bord',
  contacts: 'Contacts',
  suivi: 'Suivi des tirages',
  interactions: 'Interactions',
  taches: 'Tâches & Relances',
  agenda: 'Agenda',
  pointage: 'Pointage',
  rapport: 'Rapports & KPI',
  templates: 'Templates',
  parametres: 'Paramètres',
  administration: 'Administration',
};

export default function Layout({ currentPage, onNavigate, children, profile }: LayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const today = formatInTimezone(new Date(), profile?.timezone, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const title = PAGE_TITLES[currentPage] || '';

  return (
    <div className="flex min-h-screen bg-slate-50 overflow-x-hidden">
      <Sidebar currentPage={currentPage} onNavigate={onNavigate} profile={profile} mobileOpen={mobileMenuOpen} onMobileClose={() => setMobileMenuOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col overflow-x-hidden lg:ml-64">
        {/* Topbar */}
        <header className="sticky top-0 z-30 flex h-14 flex-shrink-0 items-center justify-between border-b border-slate-200 bg-white px-3 sm:px-4 lg:px-6">
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setMobileMenuOpen(true)} aria-label="Ouvrir le menu" className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden">
              <Menu className="h-5 w-5" />
            </button>
            <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
          </div>
          <div className="flex items-center gap-3">
            <p className="text-xs text-slate-400 capitalize hidden sm:block">{today}</p>
            {profile && (
              <div className="hidden text-right sm:block">
                <p className="text-xs font-semibold text-slate-700">{profile.full_name || profile.email}</p>
                <p className="max-w-[190px] text-[10px] uppercase tracking-wide text-slate-400">{roleLabel(profile.role)}</p>
              </div>
            )}
            <NotificationBell onNavigate={onNavigate} />
          </div>
        </header>
        {/* Content */}
        <main className="flex-1 min-w-0 overflow-x-hidden">
          <div className="min-w-0 p-3 sm:p-4 lg:p-6">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
