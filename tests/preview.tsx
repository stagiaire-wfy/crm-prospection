import React from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { FinancePage } from "../src/admin/pages/FinancePage";
import { ClientReportsPage } from "../src/admin/pages/ClientReportsPage";
import { RecurringEmailsPage } from "../src/admin/pages/RecurringEmailsPage";
import { ReseauxSociauxPage } from "../src/admin/pages/ReseauxSociauxPage";
import "../src/index.css";
const page = new URLSearchParams(location.search).get("page");
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <MemoryRouter>
      <main className="min-h-screen bg-slate-50 p-4 sm:p-8">
        <div className="mx-auto max-w-6xl">
          {page === "reports" ? (
            <ClientReportsPage />
          ) : page === "social" ? (
            <ReseauxSociauxPage />
          ) : page === "emails" ? (
            <RecurringEmailsPage />
          ) : (
            <FinancePage />
          )}
        </div>
      </main>
    </MemoryRouter>
  </React.StrictMode>,
);
