import { useCallback, useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import {
  ENTITIES,
  money,
  totals,
  vatProgress,
  type Entity,
  type Movement,
  type Scope,
} from "../lib/finance";
import { EntityFilter } from "../components/EntityFilter";
import PageHeader from "../../ui/PageHeader";
const field = "rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm";
type Vat = {
  base_limit_cents: number | null;
  increased_limit_cents: number | null;
  prior_revenue_cents: number | null;
  adjustment_cents: number;
  note: string;
};
const empty: Vat = {
  base_limit_cents: null,
  increased_limit_cents: null,
  prior_revenue_cents: null,
  adjustment_cents: 0,
  note: "",
};
export function FinancePage() {
  const [scope, setScope] = useState<Scope>("all");
  const [year, setYear] = useState(new Date().getFullYear());
  const [rows, setRows] = useState<Movement[]>([]);
  const [vat, setVat] = useState<Vat>(empty);
  const [draft, setDraft] = useState<Vat>(empty);
  const [status, setStatus] = useState<
    Record<string, { configured: boolean; synced_at?: string }>
  >({});
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [direction, setDirection] = useState("all");
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    setRows([]);
    setStatus({});
    try {
      const loaded: Movement[] = [];
      for (let from = 0; ; from += 1000) {
        const r = await supabase
          .from("qonto_transactions")
          .select("*")
          .gte("date_paiement", `${year}-01-01`)
          .lte("date_paiement", `${year}-12-31`)
          .order("date_paiement", { ascending: false })
          .order("id")
          .range(from, from + 999);
        if (r.error) throw r.error;
        loaded.push(...(r.data as Movement[]));
        if (r.data.length < 1000) break;
      }
      const [v, s] = await Promise.all([
        supabase
          .from("vat_year_settings")
          .select("*")
          .eq("year", year)
          .eq("legal_entity", "webfityou")
          .maybeSingle(),
        supabase.from("qonto_sync_state").select("*"),
      ]);
      if (v.error || s.error) throw v.error || s.error;
      setRows(loaded);
      setVat(v.data ?? empty);
      setDraft(v.data ?? empty);
      const result: typeof status = {};
      for (const entity of Object.keys(ENTITIES)) {
        const r = await supabase.functions.invoke("qonto-sync", {
          body: { action: "status", entity },
        });
        result[entity] = {
          configured: !r.error && r.data?.configured === true,
          synced_at: s.data?.find((x) => x.legal_entity === entity)?.synced_at,
        };
      }
      setStatus(result);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [year]);
  useEffect(() => {
    void load();
  }, [load]);
  const sync = async (entity: Entity) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const r = await supabase.functions.invoke("qonto-sync", {
        body: { entity },
      });
      if (r.error || r.data?.error) {
        let message = r.data?.error;
        try {
          message ??= (await r.error.context.json()).error;
        } catch {
          /* no body */
        }
        throw new Error(message || "Synchronisation impossible.");
      }
      setNotice(
        `${ENTITIES[entity]} synchronisé.${r.data.ignores?.length ? " Certaines ressources Qonto sont inaccessibles avec cette clé." : ""}`,
      );
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const classify = async (row: Movement, patch: Partial<Movement>) => {
    setBusy(true);
    const r = await supabase
      .from("qonto_transactions")
      .update(patch)
      .eq("id", row.id)
      .select("id")
      .single();
    if (r.error) setError(r.error.message);
    else
      setRows((current) =>
        current.map((x) => (x.id === row.id ? { ...x, ...patch } : x)),
      );
    setBusy(false);
  };
  const save = async () => {
    setBusy(true);
    setError("");
    const r = await supabase
      .from("vat_year_settings")
      .upsert(
        { ...draft, year, legal_entity: "webfityou" },
        { onConflict: "brand_id,legal_entity,year" },
      );
    if (r.error) setError(r.error.message);
    else {
      setVat(draft);
      setNotice("Paramètres annuels enregistrés.");
    }
    setBusy(false);
  };
  const selected = rows.filter(
    (r) => scope === "all" || r.legal_entity === scope,
  );
  const total = totals(selected);
  const progress = vatProgress(
    rows,
    vat.adjustment_cents,
    vat.base_limit_cents,
  );
  const shown = selected.filter(
    (r) =>
      (direction === "all" || r.side === direction) &&
      r.libelle.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <div className="space-y-5">
      <PageHeader
        title="Pilotage financier"
        subtitle="Entrées, sorties et suivi annuel de vos deux entreprises."
      />
      <div className="flex flex-wrap justify-between gap-3">
        <EntityFilter value={scope} onChange={setScope} />
        <label className="text-sm">
          Année{" "}
          <input
            className={field}
            type="number"
            min="2020"
            max="2100"
            value={year}
            onChange={(e) => {
              const n = Number(e.target.value);
              if (n >= 2020 && n <= 2100) setYear(n);
            }}
          />
        </label>
      </div>
      {error && (
        <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-700">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-xl bg-blue-50 p-4 text-blue-800">
          {notice}
        </p>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {Object.entries(ENTITIES)
          .filter(([id]) => scope === "all" || scope === id)
          .map(([id, name]) => (
            <section key={id} className="rounded-xl border bg-white p-5">
              <h2 className="font-semibold">{name}</h2>
              <p className="my-2 text-sm text-slate-500">
                {status[id]?.configured
                  ? "Connexion Qonto configurée"
                  : "Connexion Qonto à configurer dans Supabase"}
                {status[id]?.synced_at &&
                  ` · Dernier import ${new Date(status[id].synced_at!).toLocaleString("fr-FR")}`}
              </p>
              <button
                disabled={busy || loading || !status[id]?.configured}
                onClick={() => void sync(id as Entity)}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm text-white disabled:opacity-40"
              >
                {busy ? "Traitement…" : "Synchroniser Qonto"}
              </button>
            </section>
          ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          ["Entrées bancaires", total.income],
          ["Sorties bancaires", total.expense],
          ["Flux net", total.net],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border bg-white p-5">
            <p className="text-sm text-slate-500">{label}</p>
            <p className="mt-2 text-2xl font-semibold">
              {loading ? "…" : money(Number(value))}
            </p>
          </div>
        ))}
      </div>
      <p className="text-xs text-slate-500">
        Opérations finalisées importées, hors virements internes classés. Le
        flux net représente les mouvements de l’année, pas le solde du compte.
        Les dépenses prévisionnelles ne sont pas ajoutées aux paiements
        bancaires.
      </p>
      {scope !== "digital-ia" && (
        <section className="rounded-xl border border-blue-200 bg-blue-50/50 p-5">
          <h2 className="font-semibold">
            WebFitYou · Surveillance de la franchise TVA {year}
          </h2>
          <p className="my-3 text-2xl font-semibold">
            {money(progress.revenue)}{" "}
            <span className="text-sm font-normal text-slate-500">
              de CA HT qualifié
            </span>
          </p>
          <div className="h-2 overflow-hidden rounded bg-blue-100">
            <div
              className="h-full bg-blue-600"
              style={{ width: `${progress.percent}%` }}
            />
          </div>
          <p className="mt-3 text-sm">
            {progress.remaining === null
              ? "Renseignez les seuils applicables à votre activité et à cette année."
              : progress.remaining < 0
                ? `Seuil de base dépassé de ${money(-progress.remaining)}.`
                : `Marge avant le seuil de base ${money(progress.remaining)}.`}
          </p>
          <p className="mt-2 text-sm text-amber-800">
            {progress.pending} entrée(s) à qualifier.{" "}
            {vat.increased_limit_cents !== null &&
            progress.revenue >= vat.increased_limit_cents
              ? "Seuil majoré atteint. Vérifiez la date de prise d’effet de la TVA. "
              : ""}
            {vat.prior_revenue_cents !== null &&
            vat.base_limit_cents !== null &&
            vat.prior_revenue_cents > vat.base_limit_cents
              ? "Le CA N−1 dépasse le seuil de base renseigné. Vérifiez votre régime applicable cette année. "
              : ""}
            Ce suivi reste indicatif tant que la couverture des encaissements et
            les règles applicables ne sont pas validées.
          </p>
          <details className="mt-4">
            <summary className="cursor-pointer text-sm font-medium">
              Paramètres TVA et reprise historique
            </summary>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {(
                [
                  ["base_limit_cents", "Seuil de base (€)"],
                  ["increased_limit_cents", "Seuil majoré (€)"],
                  ["prior_revenue_cents", "CA HT de l’année précédente (€)"],
                  [
                    "adjustment_cents",
                    "Ajustement HT hors opérations importées (€)",
                  ],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="grid gap-1 text-sm">
                  {label}
                  <input
                    type="number"
                    step="0.01"
                    className={field}
                    value={draft[key] === null ? "" : draft[key] / 100}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        [key]:
                          e.target.value === ""
                            ? key === "adjustment_cents"
                              ? 0
                              : null
                            : Math.round(Number(e.target.value) * 100),
                      })
                    }
                  />
                </label>
              ))}
            </div>
            <label className="mt-3 grid gap-1 text-sm">
              Source des seuils et justification de l’ajustement
              <textarea
                className={field}
                value={draft.note}
                onChange={(e) => setDraft({ ...draft, note: e.target.value })}
              />
            </label>
            <button
              disabled={busy}
              onClick={() => void save()}
              className="mt-3 rounded bg-blue-700 px-4 py-2 text-white"
            >
              Enregistrer
            </button>
          </details>
        </section>
      )}
      <section className="rounded-xl border bg-white p-5">
        <div className="mb-4 flex flex-wrap gap-3">
          <h2 className="flex-1 font-semibold">Mouvements · {shown.length}</h2>
          <input
            aria-label="Rechercher un mouvement"
            className={field}
            placeholder="Rechercher…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            aria-label="Sens des mouvements"
            className={field}
            value={direction}
            onChange={(e) => setDirection(e.target.value)}
          >
            <option value="all">Entrées et sorties</option>
            <option value="credit">Entrées</option>
            <option value="debit">Sorties</option>
          </select>
        </div>
        <div className="max-h-[36rem] overflow-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr>
                {[
                  "Date / entreprise",
                  "Libellé",
                  "Montant",
                  "Qualification",
                ].map((x) => (
                  <th className="p-2" key={x}>
                    {x}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id} className="border-t">
                  <td className="p-2">
                    {r.date_paiement}
                    <span className="block text-xs text-slate-500">
                      {ENTITIES[r.legal_entity]}
                    </span>
                  </td>
                  <td className="p-2">{r.libelle}</td>
                  <td
                    className={`whitespace-nowrap p-2 ${r.side === "credit" ? "text-emerald-700" : "text-slate-800"}`}
                  >
                    {r.side === "credit" ? "+" : "−"}
                    {money(r.montant_cents)}
                  </td>
                  <td className="p-2">
                    <label className="flex gap-2 text-xs">
                      <input
                        type="checkbox"
                        disabled={busy}
                        checked={r.internal_transfer}
                        onChange={(e) =>
                          void classify(r, {
                            internal_transfer: e.target.checked,
                            revenue_ht_cents: null,
                          })
                        }
                      />
                      Virement interne
                    </label>
                    {r.side === "credit" && !r.internal_transfer && (
                      <label className="mt-2 block text-xs">
                        CA HT retenu (€), 0 si hors CA
                        <input
                          key={`${r.id}-${r.revenue_ht_cents}`}
                          aria-label={`CA HT ${r.libelle}`}
                          type="number"
                          min="0"
                          step="0.01"
                          disabled={busy}
                          defaultValue={
                            r.revenue_ht_cents === null
                              ? ""
                              : r.revenue_ht_cents / 100
                          }
                          placeholder="À qualifier"
                          className={`${field} mt-1 w-32`}
                          onBlur={(e) => {
                            const v =
                              e.target.value === ""
                                ? null
                                : Math.round(Number(e.target.value) * 100);
                            if (
                              v !== r.revenue_ht_cents &&
                              (v === null || (Number.isFinite(v) && v >= 0))
                            )
                              void classify(r, { revenue_ht_cents: v });
                          }}
                        />
                      </label>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!shown.length && (
            <p className="p-8 text-center text-slate-500">
              {loading
                ? "Chargement…"
                : "Aucun mouvement importé pour cette sélection."}
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
