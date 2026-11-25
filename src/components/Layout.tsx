import { ReactNode, useState } from 'react';
import { Menu, Phone, Search } from 'lucide-react';
import { useEffect } from 'react';
import CommandPalette from './CommandPalette';
import ScriptModal from './ScriptModal';
import Sidebar from './Sidebar';
import NotificationBell from './NotificationBell';
import type { Profile } from '../types/database';
import UserMenu from './UserMenu';
import { pageTitle, sectionOf } from '../navigation';

type LayoutProps = {
  currentPage: string;
  onNavigate: (page: string) => void;
  onOpenContact: (id: string) => void;
  children: ReactNode;
  profile: Profile | null;
};

export default function Layout({ currentPage, onNavigate, onOpenContact, children, profile }: LayoutProps) {
  const [searchOpen, setSearchOpen] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setSearchOpen(o => !o); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showScript, setShowScript] = useState(false);
  const title = pageTitle(currentPage);
  const section = sectionOf(currentPage);

  return (
    <div className="flex min-h-screen bg-white overflow-x-hidden">
      <Sidebar currentPage={currentPage} onNavigate={onNavigate} profile={profile} mobileOpen={mobileMenuOpen} onMobileClose={() => setMobileMenuOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col overflow-x-hidden lg:ml-64">
        {/* Barre du haut : repère de page · recherche · notifications · compte */}
        <header className="sticky top-0 z-30 flex h-14 flex-shrink-0 items-center gap-3 border-b border-slate-200 bg-white/90 px-3 backdrop-blur sm:px-4 lg:px-6">
          <div className="flex min-w-0 items-center gap-2 lg:w-64">
            <button type="button" onClick={() => setMobileMenuOpen(true)} aria-label="Ouvrir le menu" className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"><Menu className="h-5 w-5" /></button>
            <div className="min-w-0 leading-tight">
              {section && <p className="hidden truncate text-[11px] text-slate-400 sm:block">{section}</p>}
              <h2 className="truncate text-sm font-semibold text-slate-900">{title}</h2>
            </div>
          </div>

          <button type="button" onClick={() => setSearchOpen(true)} aria-label="Rechercher" className="mx-auto hidden h-9 w-full max-w-md items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-400 transition-colors hover:border-slate-300 hover:bg-white sm:flex">
            <Search className="h-4 w-4" /><span className="flex-1 text-left">Rechercher un contact, un client, une page…</span><kbd className="rounded border border-slate-200 bg-white px-1.5 text-[10px] text-slate-400">⌘K</kbd>
          </button>

          <div className="ml-auto flex items-center gap-1 sm:ml-0">
            <button type="button" aria-label="Rechercher" onClick={() => setSearchOpen(true)} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 sm:hidden"><Search className="h-5 w-5" /></button>
            <NotificationBell onNavigate={onNavigate} />
            {profile && <UserMenu profile={profile} onNavigate={onNavigate} onSearch={() => setSearchOpen(true)} />}
          </div>
        </header>
        {/* Content */}
        <main className="flex-1 min-w-0 overflow-x-hidden">
          <div className="min-w-0 p-3 sm:p-4 lg:p-6">
            {children}
          </div>
        </main>
      </div>
      <button
        type="button"
        onClick={() => setShowScript(true)}
        aria-label="Ouvrir le script d'appel"
        title="Script d'appel"
        className="fixed bottom-5 right-5 z-40 flex h-12 w-12 items-center justify-center rounded-full bg-slate-900 text-white shadow-lg transition-transform hover:scale-105 hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 focus-visible:ring-offset-2 sm:bottom-6 sm:right-6"
      >
        <Phone className="h-5 w-5" />
      </button>
      <CommandPalette open={searchOpen} onClose={() => setSearchOpen(false)} isAdmin={profile?.role === 'admin'} onNavigate={onNavigate} onOpenContact={onOpenContact} />
      <ScriptModal isOpen={showScript} onClose={() => setShowScript(false)} />
    </div>
  );
}
