import { FinancePage } from './pages/FinancePage';
import { ClientReportsPage } from './pages/ClientReportsPage';
import { ClientGeoPage } from './pages/ClientGeoPage';
import { RecurringEmailsPage } from './pages/RecurringEmailsPage';
import { MemoryRouter, Route, Routes, Navigate } from 'react-router-dom';
import { AdminAuthProvider } from './contexts/AuthContext';
import type { Profile } from '../types/database';
import { DashboardPage } from './pages/DashboardPage';
import { ClientsPage } from './pages/ClientsPage';
import { ClientFormPage } from './pages/ClientFormPage';
import { ClientDetailPage } from './pages/ClientDetailPage';
import { DevisPage } from './pages/DevisPage';
import { ContratsPage } from './pages/ContratsPage';
import { SuiviClientsPage } from './pages/SuiviClientsPage';
import { FacturesPage } from './pages/FacturesPage';
import { AbonnementsPage } from './pages/AbonnementsPage';
import { SeoPage } from './pages/SeoPage';
import { ReseauxSociauxPage } from './pages/ReseauxSociauxPage';
import CalendrierEditorial from '../growth/CalendrierEditorial';
import { TemplatesEmailPage } from './pages/TemplatesEmailPage';
import { CampagnesEmailPage } from './pages/CampagnesEmailPage';
import { SettingsPage } from './pages/SettingsPage';
import { CodesPage } from './pages/CodesPage';
import { DepensesPage } from './pages/DepensesPage';
import { ClientSeoPage } from './pages/ClientSeoPage';

export default function AdminModule({ profile, path = '/' }: { profile: Profile | null; path?: string }) {
  if (profile?.role !== 'admin') {
    return <div className="p-8 text-slate-500">Accès réservé aux administrateurs.</div>;
  }

  return (
    <AdminAuthProvider profile={profile}>
      <MemoryRouter initialEntries={[path]}>
        <div className="mx-auto max-w-7xl">
          <div>
            <Routes>
<Route path="/finance" element={<FinancePage/>}/><Route path="/rapports-clients" element={<ClientReportsPage/>}/><Route path="/geo" element={<ClientGeoPage/>}/><Route path="/emails-recurrents" element={<RecurringEmailsPage/>}/>
              <Route path="/" element={<DashboardPage />} />
              <Route path="/suivi" element={<SuiviClientsPage />} />
              <Route path="/clients" element={<ClientsPage />} />
              <Route path="/clients/new" element={<ClientFormPage />} />
              <Route path="/clients/:id/edit" element={<ClientFormPage />} />
              <Route path="/clients/:id" element={<ClientDetailPage />} />
              <Route path="/devis" element={<DevisPage />} />
              <Route path="/contrats" element={<ContratsPage />} />
              <Route path="/factures" element={<FacturesPage />} />
              <Route path="/abonnements" element={<AbonnementsPage />} />
              <Route path="/seo" element={<SeoPage />} />
              <Route path="/seo/:clientId" element={<ClientSeoPage />} />
              <Route path="/social" element={<ReseauxSociauxPage />} />
              <Route path="/calendrier" element={<CalendrierEditorial scope="clients" />} />
              <Route path="/templates-email" element={<TemplatesEmailPage />} />
              <Route path="/campagnes-email" element={<CampagnesEmailPage />} />
              <Route path="/depenses" element={<DepensesPage />} />
              <Route path="/codes" element={<CodesPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="*" element={<Navigate to="/" />} />
            </Routes>
          </div>
        </div>
      </MemoryRouter>
    </AdminAuthProvider>
  );
}
