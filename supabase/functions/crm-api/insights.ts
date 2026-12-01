// Lecture (Google Sheets, historique SEO / GEO, publicité) et actualisations demandées par les agents.
// Tout est cloisonné par marque ; aucun jeton ni clé n'est jamais renvoyé.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

export type Result = { status: number; body: Record<string, unknown> };
const ok = (data: unknown, meta?: unknown): Result => ({ status: 200, body: meta ? { data, meta } : { data } });
const fail = (status: number, error: string): Result => ({ status, body: { error } });
const intIn = (value: string | null, fallback: number, min: number, max: number) => {
  const n = value === null ? NaN : Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.trunc(n))) : fallback;
};

export async function listSheets(service: SupabaseClient, brandId: string): Promise<Result> {
  const { data, error } = await service.from("automation_sheets").select("id, titre, url, client_id, created_at, clients(entreprise, prenom, nom)").eq("brand_id", brandId).order("created_at", { ascending: false });
  return error ? fail(400, error.message) : ok(data ?? []);
}

type Sheet = { name: string; columns: string[]; rows: (string | number)[][] };

// /seo : liste des tirages. /seo/{id|latest} : rapports disponibles, puis lignes avec ?report=
export async function seo(service: SupabaseClient, brandId: string, id: string, params: URLSearchParams): Promise<Result> {
  const kind = params.get("kind") === "google_genai" ? "google_genai" : "google_seo";
  const base = () => service.from("seo_snapshots");
  if (!id) {
    const { data, error } = await base().select("id, kind, pulled_at, period_start, period_end, totals").eq("brand_id", brandId).eq("kind", kind)
      .order("pulled_at", { ascending: false }).limit(intIn(params.get("limit"), 30, 1, 200));
    return error ? fail(400, error.message) : ok(data ?? []);
  }
  if (id !== "latest" && !/^[0-9a-f-]{36}$/i.test(id)) return fail(400, "Identifiant invalide.");
  let query = base().select("id, kind, pulled_at, period_start, period_end, totals, sheets").eq("brand_id", brandId);
  query = id === "latest" ? query.eq("kind", kind).order("pulled_at", { ascending: false }).limit(1) : query.eq("id", id);
  const { data, error } = await query.maybeSingle();
  if (error) return fail(400, error.message);
  if (!data) return fail(404, "Tirage introuvable.");
  const { sheets, ...snapshot } = data as Record<string, unknown> & { sheets: Sheet[] };
  const wanted = params.get("report");
  if (!wanted) return ok({ ...snapshot, reports: (sheets ?? []).map(s => ({ name: s.name, columns: s.columns, rows: s.rows.length })) });
  const sheet = (sheets ?? []).find(s => s.name.toLowerCase() === wanted.toLowerCase());
  if (!sheet) return fail(404, `Rapport inconnu. Disponibles : ${(sheets ?? []).map(s => s.name).join(", ")}`);
  const search = (params.get("search") ?? "").toLowerCase();
  const rows = search ? sheet.rows.filter(r => r.some(v => String(v).toLowerCase().includes(search))) : sheet.rows;
  const limit = intIn(params.get("limit"), 100, 1, 1000);
  const offset = intIn(params.get("offset"), 0, 0, 1_000_000);
  return ok({ ...snapshot, report: sheet.name, columns: sheet.columns, rows: rows.slice(offset, offset + limit) }, { limit, offset, total: rows.length });
}

// ─── Publicité ───
export type AdRow = { entity_id: string; entity_name: string | null; campaign_name: string | null; day: string; hour: number; impressions: number; clicks: number; spend: number; conversions: number };
const GROUPS: Record<string, string> = {
  day: "campaign_day", campaign: "campaign_day", ad: "ad_day", keyword: "keyword_day", search_term: "search_term_day",
  device: "device_day", country: "country_day", hour: "campaign_hour", date_hour: "campaign_hour", weekday_hour: "campaign_hour",
};
const SORTS = ["label", "impressions", "clicks", "spend", "conversions", "ctr", "cpc", "cpm", "cpa", "cvr"];
const WEEKDAYS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
const round = (n: number) => Math.round(n * 10_000) / 10_000;
const two = (n: number) => String(n).padStart(2, "0");

const metrics = (rows: AdRow[]) => {
  const t = rows.reduce((a, r) => ({ impressions: a.impressions + Number(r.impressions), clicks: a.clicks + Number(r.clicks), spend: a.spend + Number(r.spend), conversions: a.conversions + Number(r.conversions) }), { impressions: 0, clicks: 0, spend: 0, conversions: 0 });
  const ratio = (top: number, bottom: number, factor = 1) => bottom ? round((top / bottom) * factor) : null;
  return { ...t, spend: round(t.spend), ctr: ratio(t.clicks, t.impressions, 100), cpc: ratio(t.spend, t.clicks), cpm: ratio(t.spend, t.impressions, 1000), cpa: ratio(t.spend, t.conversions), cvr: ratio(t.conversions, t.clicks, 100) };
};

export function aggregate(rows: AdRow[], group: string, sort: string, ascending: boolean) {
  const groups = new Map<string, { label: string; campaign: string | null; rows: AdRow[] }>();
  for (const r of rows) {
    const weekday = (new Date(`${r.day}T12:00:00Z`).getUTCDay() + 6) % 7;
    const [key, label] = group === "day" ? [r.day, r.day]
      : group === "hour" ? [two(r.hour), `${two(r.hour)} h`]
      : group === "date_hour" ? [`${r.day} ${two(r.hour)}`, `${r.day} ${two(r.hour)} h`]
      : group === "weekday_hour" ? [`${weekday} ${two(r.hour)}`, `${WEEKDAYS[weekday]} ${two(r.hour)} h`]
      : [r.entity_id, r.entity_name || r.entity_id];
    const entry = groups.get(key) ?? { label, campaign: ["ad", "keyword", "search_term"].includes(group) ? r.campaign_name : null, rows: [] };
    entry.rows.push(r);
    groups.set(key, entry);
  }
  const timed = ["day", "hour", "date_hour", "weekday_hour"].includes(group);
  const list = [...groups].map(([key, g]) => ({ key, label: g.label, ...(g.campaign ? { campaign: g.campaign } : {}), ...metrics(g.rows) }));
  // Les valeurs absentes (CPC sans clic…) restent en fin de liste dans les deux sens.
  return list.sort((a, b) => {
    const way = ascending ? 1 : -1;
    if (sort === "label") return way * (timed ? a.key.localeCompare(b.key) : a.label.localeCompare(b.label, "fr"));
    const x = a[sort as "cpc"], y = b[sort as "cpc"];
    if (x == null || y == null) return x == null ? (y == null ? 0 : 1) : -1;
    return way * (x - y);
  });
}

export async function ads(service: SupabaseClient, brandId: string, params: URLSearchParams, today = new Date()): Promise<Result> {
  const platform = params.get("platform") || "chatgpt_ads";
  if (!["chatgpt_ads", "google_ads"].includes(platform)) return fail(400, "platform : chatgpt_ads ou google_ads.");
  const group = params.get("group") || "day";
  if (!GROUPS[group]) return fail(400, `group : ${Object.keys(GROUPS).join(", ")}.`);
  const timed = ["day", "hour", "date_hour", "weekday_hour"].includes(group);
  const sort = params.get("sort") || (timed ? "label" : "spend");
  if (!SORTS.includes(sort)) return fail(400, `sort : ${SORTS.join(", ")}.`);
  // Chiffres arrêtés à la veille : la régie les consolide sous 24 h.
  const day = (offset: number) => new Date(today.getTime() - offset * 86_400_000).toISOString().slice(0, 10);
  const date = (name: string, fallback: string) => /^\d{4}-\d{2}-\d{2}$/.test(params.get(name) ?? "") ? params.get(name)! : fallback;
  const to = [date("to", day(1)), day(1)].sort()[0];
  const from = date("from", day(30));

  const rows: AdRow[] = [];
  for (let start = 0; start < 100_000; start += 1000) {
    let query = service.from("ads_stats").select("entity_id, entity_name, campaign_name, day, hour, impressions, clicks, spend, conversions")
      .eq("brand_id", brandId).eq("platform", platform).eq("level", GROUPS[group]).gte("day", from).lte("day", to);
    if (params.get("campaign")) query = query.eq("campaign_name", params.get("campaign")!);
    const { data, error } = await query.order("day").order("entity_id").order("hour").range(start, start + 999);
    if (error) return fail(400, error.message);
    rows.push(...(data ?? []) as AdRow[]);
    if ((data ?? []).length < 1000) break;
  }
  const { data: connection } = await service.from("integration_connections").select("info").eq("brand_id", brandId).eq("service", platform).maybeSingle();
  const info = (connection?.info ?? {}) as { currency?: string; last_sync?: string };
  const list = aggregate(rows, group, sort, params.get("ascending") === "true" || (timed && sort === "label" && params.get("ascending") !== "false"));
  const limit = intIn(params.get("limit"), 200, 1, 1000);
  return ok(list.slice(0, limit), {
    platform, group, from, to, total_lines: list.length, totals: metrics(rows), currency: info.currency ?? "EUR", last_sync: info.last_sync ?? null,
    ...(GROUPS[group] === "campaign_hour" ? { note: "Détail horaire conservé environ 30 jours par la régie ; pas de conversions heure par heure." } : {}),
  });
}

// ─── Actualisations (lecture chez les fournisseurs : aucun envoi, aucune dépense) ───
export type SyncContext = { brandId: string; userId: string; url: string; serviceKey: string; fetcher?: typeof fetch; now?: number };

export async function sync(service: SupabaseClient, target: string, body: Record<string, unknown>, context: SyncContext): Promise<Result> {
  const now = context.now ?? Date.now();
  const recent = (iso: unknown, minutes: number) => typeof iso === "string" && now - new Date(iso).getTime() < minutes * 60_000;
  const run = async (name: string, payload: Record<string, unknown>) => {
    const response = await (context.fetcher ?? fetch)(`${context.url}/functions/v1/${name}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${context.serviceKey}`, "Content-Type": "application/json", "x-crm-brand": context.brandId, "x-crm-user": context.userId },
      body: JSON.stringify(payload),
    });
    return { ok: response.ok, status: response.status, data: await response.json().catch(() => ({})) as Record<string, unknown> };
  };
  const relay = (r: { ok: boolean; status: number; data: Record<string, unknown> }, summary: () => unknown): Result =>
    r.ok ? ok(summary()) : fail(r.status === 401 ? 502 : r.status, String(r.data.error ?? r.data.message ?? `Erreur ${r.status}`));

  if (target === "inbound") {
    const r = await run("mailbox", { action: "inbound_sync" });
    return relay(r, () => r.data);
  }
  if (target === "seo") {
    const { data: last } = await service.from("seo_snapshots").select("pulled_at").eq("brand_id", context.brandId).eq("kind", "google_seo").order("pulled_at", { ascending: false }).limit(1).maybeSingle();
    if (recent(last?.pulled_at, 10)) return fail(429, "Un tirage SEO a été fait il y a moins de 10 minutes : utilisez-le.");
    const r = await run("google-seo", { action: "export", days: Math.min(487, Math.max(7, Number(body.days) || 28)) });
    // Les tableaux complets restent dans le CRM : seul le résumé est renvoyé.
    return relay(r, () => ({ id: r.data.id, pulled_at: r.data.pulledAt, period_start: r.data.startDate, period_end: r.data.endDate, totals: r.data.totals, errors: r.data.errors }));
  }
  if (target === "ads") {
    const platform = body.platform === "google_ads" ? "google_ads" : "chatgpt_ads";
    const { data: connection } = await service.from("integration_connections").select("info").eq("brand_id", context.brandId).eq("service", platform).maybeSingle();
    if (recent((connection?.info as { last_sync?: string } | undefined)?.last_sync, 5)) return fail(429, "Les statistiques ont moins de 5 minutes : utilisez-les.");
    const r = await run("ads-sync", { action: "sync", platform, days: Math.min(364, Math.max(1, Number(body.days) || 90)) });
    return relay(r, () => ({ platform, saved: r.data.saved, errors: r.data.errors }));
  }
  return fail(404, "Actualisation inconnue : inbound, seo ou ads.");
}
