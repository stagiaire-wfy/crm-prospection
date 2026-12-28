import { nextOccurrence } from "../lib/recurrence";
import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import PageHeader from "../../ui/PageHeader";
const field = "rounded-lg border border-slate-200 p-2 text-sm";
type Schedule = {
  id: string;
  client_id: string;
  subject: string;
  body: string;
  next_date: string;
  frequency: string;
  active: boolean;
};

export function RecurringEmailsPage() {
  const [clients, setClients] = useState<
    { id: string; entreprise: string; nom: string; email: string }[]
  >([]);
  const [rows, setRows] = useState<Schedule[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState("");
  const [preview, setPreview] = useState<Schedule | null>(null);
  const blank = {
    client_id: "",
    subject: "Votre suivi mensuel WebFitYou",
    body: "Bonjour,\n\nVoici le point sur votre site et les prochaines actions prévues.\n\nBonne journée,\nWebFitYou",
    next_date: new Date().toISOString().slice(0, 10),
    frequency: "monthly",
    active: true,
  };
  const [form, setForm] = useState(blank);
  const load = async () => {
    const [a, b] = await Promise.all([
      supabase
        .from("clients")
        .select("id,entreprise,nom,email")
        .order("entreprise"),
      supabase.from("client_recurring_emails").select("*").order("next_date"),
    ]);
    if (a.error || b.error) setError((a.error || b.error)!.message);
    else {
      setClients(a.data ?? []);
      setRows(b.data ?? []);
    }
  };
  useEffect(() => {
    void load();
  }, []);
  const send = async (r: Schedule) => {
    const c = clients.find((c) => c.id === r.client_id);
    if (!c?.email) {
      setError("Ce client ne possède pas d’adresse email.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await supabase.functions.invoke("send-email", {
        body: {
          to: c.email,
          subject: r.subject,
          text: r.body,
          html: r.body
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/\n/g, "<br>"),
        },
      });
      if (result.error || !result.data?.success)
        throw new Error(
          result.data?.error || result.error?.message || "Envoi refusé.",
        );
      setPreview(null);
      const saved = await supabase
        .from("client_recurring_emails")
        .update({
          next_date: nextOccurrence(r.next_date, r.frequency),
          last_prepared_at: new Date().toISOString(),
        })
        .eq("id", r.id);
      if (saved.error)
        throw new Error(
          "Email envoyé, mais échéance non mise à jour. Corrigez la date avant un nouvel envoi.",
        );
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-5">
      <PageHeader
        title="Emails récurrents clients"
        subtitle="Préparez vos messages mensuels, trimestriels ou annuels. Vous validez chaque envoi avant le passage à l’échéance suivante."
      />
      {error && (
        <p role="alert" className="rounded bg-red-50 p-3 text-red-700">
          {error}
        </p>
      )}
      <details
        className="rounded-xl border bg-white p-5"
        open={editing ? true : undefined}
      >
        <summary className="cursor-pointer font-medium">
          {editing ? "Modifier le suivi" : "Créer un suivi récurrent"}
        </summary>
        <form
          className="mt-4 grid gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            const q = editing
              ? supabase
                  .from("client_recurring_emails")
                  .update(form)
                  .eq("id", editing)
              : supabase.from("client_recurring_emails").insert(form);
            const r = await q;
            if (r.error) setError(r.error.message);
            else {
              setEditing("");
              setForm(blank);
              await load();
            }
            setBusy(false);
          }}
        >
          <label>
            Client{" "}
            <select
              required
              className={field}
              value={form.client_id}
              onChange={(e) => setForm({ ...form, client_id: e.target.value })}
            >
              <option value="">Choisir</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.entreprise || c.nom}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1">
            Objet
            <input
              required
              className={field}
              value={form.subject}
              onChange={(e) => setForm({ ...form, subject: e.target.value })}
            />
          </label>
          <label className="grid gap-1">
            Message
            <textarea
              required
              rows={6}
              className={field}
              value={form.body}
              onChange={(e) => setForm({ ...form, body: e.target.value })}
            />
          </label>
          <div className="flex flex-wrap gap-3">
            <label>
              Prochaine date{" "}
              <input
                required
                type="date"
                className={field}
                value={form.next_date}
                onChange={(e) =>
                  setForm({ ...form, next_date: e.target.value })
                }
              />
            </label>
            <select
              aria-label="Fréquence"
              className={field}
              value={form.frequency}
              onChange={(e) => setForm({ ...form, frequency: e.target.value })}
            >
              <option value="monthly">Mensuel</option>
              <option value="quarterly">Trimestriel</option>
              <option value="yearly">Annuel</option>
            </select>
            <button
              disabled={busy}
              className="rounded-lg bg-slate-900 px-4 py-2 text-white"
            >
              Enregistrer
            </button>
          </div>
        </form>
      </details>
      <ul className="divide-y rounded-xl border bg-white">
        {rows.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-3 p-4">
            <div className="flex-1">
              <p className="font-medium">
                {clients.find((c) => c.id === r.client_id)?.entreprise ||
                  clients.find((c) => c.id === r.client_id)?.nom}{" "}
                · {r.subject}
              </p>
              <p className="text-sm text-slate-500">
                {r.active ? `Prochaine échéance ${r.next_date}` : "En pause"}
                {r.active &&
                r.next_date <= new Date().toISOString().slice(0, 10)
                  ? " · À envoyer"
                  : ""}
              </p>
            </div>
            <button
              className={field}
              onClick={() => {
                setEditing(r.id);
                setForm(r);
              }}
            >
              Modifier
            </button>
            <button
              disabled={busy}
              className={field}
              onClick={async () => {
                setBusy(true);
                const q = await supabase
                  .from("client_recurring_emails")
                  .update({ active: !r.active })
                  .eq("id", r.id);
                if (q.error) setError(q.error.message);
                else await load();
                setBusy(false);
              }}
            >
              {r.active ? "Pause" : "Reprendre"}
            </button>
            <button
              disabled={!r.active || busy}
              className={field}
              onClick={() => setPreview(r)}
            >
              Préparer l’envoi
            </button>
          </li>
        ))}
      </ul>
      {preview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Vérifier l’email"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-5"
        >
          <div className="max-h-[90vh] w-full max-w-xl overflow-auto rounded-xl bg-white p-6">
            <h2 className="font-semibold">{preview.subject}</h2>
            <p className="my-2 text-sm text-slate-500">
              Destinataire{" "}
              {clients.find((c) => c.id === preview.client_id)?.email}
            </p>
            <p className="my-5 whitespace-pre-wrap">{preview.body}</p>
            <div className="flex gap-3">
              <button
                disabled={busy}
                className={field}
                onClick={() => setPreview(null)}
              >
                Annuler
              </button>
              <button
                disabled={busy}
                className="rounded-lg bg-blue-600 px-4 py-2 text-white"
                onClick={() => void send(preview)}
              >
                {busy ? "Envoi…" : "Envoyer et avancer l’échéance"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
