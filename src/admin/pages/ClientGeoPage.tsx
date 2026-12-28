import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import PageHeader from "../../ui/PageHeader";
export function ClientGeoPage() {
  const [clients, setClients] = useState<
    { id: string; entreprise: string; nom: string }[]
  >([]);
  const [id, setId] = useState("");
  const [rows, setRows] = useState<
    {
      id: string;
      date: string;
      engine: string;
      query: string;
      mentioned: boolean;
    }[]
  >([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    engine: "ChatGPT",
    query: "",
    mentioned: false,
    source_url: "",
  });
  useEffect(() => {
    void supabase
      .from("clients")
      .select("id,entreprise,nom")
      .order("entreprise")
      .then((r) => {
        if (r.error) setError(r.error.message);
        else setClients(r.data ?? []);
      });
  }, []);
  useEffect(() => {
    let active = true;
    setRows([]);
    if (id)
      void supabase
        .from("client_geo_checks")
        .select("*")
        .eq("client_id", id)
        .order("date", { ascending: false })
        .then((r) => {
          if (active) {
            if (r.error) setError(r.error.message);
            else setRows(r.data ?? []);
          }
        });
    return () => {
      active = false;
    };
  }, [id]);
  return (
    <div className="space-y-5">
      <PageHeader
        title="GEO clients"
        subtitle="Suivez les citations dans les assistants IA. Ces relevés alimentent les rapports mensuels."
      />
      {error && (
        <p role="alert" className="text-red-700">
          {error}
        </p>
      )}
      <label>
        Client{" "}
        <select
          className="rounded-lg border p-2"
          value={id}
          onChange={(e) => setId(e.target.value)}
        >
          <option value="">Choisir</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.entreprise || c.nom}
            </option>
          ))}
        </select>
      </label>
      {id && (
        <>
          <form
            className="grid gap-3 rounded-xl border bg-white p-5 sm:grid-cols-2"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError("");
              const r = await supabase
                .from("client_geo_checks")
                .insert({
                  ...form,
                  client_id: id,
                  source_url: form.source_url || null,
                })
                .select("*")
                .single();
              if (r.error) setError(r.error.message);
              else {
                setRows([r.data, ...rows]);
                setForm({ ...form, query: "", source_url: "" });
              }
              setBusy(false);
            }}
          >
            {(["date", "engine", "query", "source_url"] as const).map(
              (key, i) => (
                <label className="grid gap-1 text-sm" key={key}>
                  {
                    [
                      "Date",
                      "Assistant IA",
                      "Requête testée",
                      "Lien source (facultatif)",
                    ][i]
                  }
                  <input
                    required={key !== "source_url"}
                    type={
                      key === "date"
                        ? "date"
                        : key === "source_url"
                          ? "url"
                          : "text"
                    }
                    className="rounded-lg border p-2"
                    value={form[key]}
                    onChange={(e) =>
                      setForm({ ...form, [key]: e.target.value })
                    }
                  />
                </label>
              ),
            )}
            <label className="text-sm">
              <input
                type="checkbox"
                checked={form.mentioned}
                onChange={(e) =>
                  setForm({ ...form, mentioned: e.target.checked })
                }
              />{" "}
              Le client est cité dans la réponse
            </label>
            <button
              disabled={busy}
              className="rounded-lg bg-slate-900 p-2 text-white"
            >
              Enregistrer le relevé
            </button>
          </form>
          <ul className="divide-y rounded-xl border bg-white">
            {rows.map((r) => (
              <li className="p-4" key={r.id}>
                <p className="font-medium">{r.query}</p>
                <p className="text-sm text-slate-500">
                  {r.date} · {r.engine} · {r.mentioned ? "Cité" : "Non cité"}
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
