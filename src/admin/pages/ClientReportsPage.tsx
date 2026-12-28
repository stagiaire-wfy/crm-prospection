import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import { ReportsTab } from "../components/ReportsTab";
import PageHeader from "../../ui/PageHeader";
export function ClientReportsPage() {
  const [clients, setClients] = useState<
    { id: string; entreprise: string; prenom: string; nom: string }[]
  >([]);
  const [id, setId] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    void supabase
      .from("clients")
      .select("id,entreprise,prenom,nom")
      .order("entreprise")
      .then((r) => {
        if (r.error) setError(r.error.message);
        else setClients(r.data ?? []);
      });
  }, []);
  return (
    <div className="space-y-5">
      <PageHeader
        title="Rapports mensuels"
        subtitle="Un PDF WebFitYou par client et par mois, archivé dans sa fiche."
      />
      {error && <p role="alert">{error}</p>}
      <label className="flex items-center gap-3 text-sm">
        Client
        <select
          className="rounded-lg border p-2"
          value={id}
          onChange={(e) => setId(e.target.value)}
        >
          <option value="">Choisir un client</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.entreprise || `${c.prenom} ${c.nom}`}
            </option>
          ))}
        </select>
      </label>
      {id ? (
        <ReportsTab key={id} clientId={id} />
      ) : (
        <p className="rounded-xl border bg-white p-8 text-slate-500">
          Sélectionnez un client pour générer son rapport ou consulter ses
          archives.
        </p>
      )}
    </div>
  );
}
