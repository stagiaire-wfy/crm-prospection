// Lecture seule des statistiques ChatGPT Ads et Google Ads, ramenées à un format commun.
export type Row = {
  platform: "chatgpt_ads" | "google_ads"; level: string; entity_id: string; day: string; hour: number;
  entity_name: string | null; campaign_name: string | null; impressions: number; clicks: number; spend: number; conversions: number;
  extra: Record<string, unknown>;
};
export type Report = { rows: Row[]; errors: string[]; currency: string | null };

const OPENAI = "https://api.ads.openai.com/v1";
const GOOGLE = "https://googleads.googleapis.com/v26";
const num = (value: unknown) => Number(value ?? 0) || 0;

// ─── ChatGPT Ads (documentation : developers.openai.com/ads/api-reference/insights) ───
type Data = Record<string, unknown>;

export async function openaiGet(key: string, path: string, params: [string, string][] = []): Promise<Data> {
  const url = new URL(`${OPENAI}${path}`);
  for (const [k, v] of params) url.searchParams.append(k, v);
  const response = await fetch(url, { headers: { Authorization: `Bearer ${key}` } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.error?.message || data.message || `HTTP ${response.status}`), { status: response.status });
  return data as Data;
}

async function openaiInsights(key: string, params: [string, string][]): Promise<Data[]> {
  const rows: Data[] = [];
  let after = "";
  for (let page = 0; page < 40; page++) {
    const data = await openaiGet(key, "/ad_account/insights", [...params, ["limit", "2000"], ...(after ? [["after", after] as [string, string]] : [])]);
    rows.push(...((data.data ?? []) as Data[]));
    if (!data.has_more || !data.last_id) break;
    after = String(data.last_id);
  }
  return rows;
}

// Jour et heure d'une ligne, dans le fuseau du compte quand il est fourni.
export function slot(row: Data, fallbackZone = "Europe/Paris"): { day: string; hour: number } {
  const zone = String(row.timezone || fallbackZone);
  if (row.start_time) {
    const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date(num(row.start_time) * 1000)).map(p => [p.type, p.value]));
    return { day: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) };
  }
  const readable = String(row.readable_time ?? "");
  return { day: readable.slice(0, 10), hour: Number(readable.slice(11, 13)) || 0 };
}

const pick = (row: Data, ...keys: string[]) => { for (const k of keys) if (row[k] != null) return String(row[k]); return ""; };

// La forme exacte des clés varie (« country_name », « country.name », objet imbriqué) : toutes sont acceptées.
export const read = (row: Data, path: string): unknown => {
  const [head, ...rest] = path.split(".");
  return row[path] ?? row[path.replace(/\./g, "_")] ?? rest.reduce<unknown>((o, k) => (o as Data | undefined)?.[k], row[head]);
};
const first = (row: Data, ...paths: string[]) => paths.map(p => read(row, p)).find(v => v != null && v !== "" && typeof v !== "object");

export async function chatgptReport(key: string, days: number): Promise<Report> {
  const rows: Row[] = [];
  const errors: string[] = [];
  const day = (offset: number) => new Date(Date.now() - offset * 86_400_000).toISOString().slice(0, 10);
  const hourEnd = Math.floor(Date.now() / 3_600_000) * 3600;

  type Spec = {
    label: string; level: string; hourly?: boolean; aggregation: string; fields: string[]; optional?: string[]; params?: [string, string][];
    identify: (r: Data) => [string, string, string | null, Record<string, unknown>?];
    metric?: (r: Data, name: "impressions" | "clicks" | "spend") => number;
  };
  const run = async (spec: Spec) => {
    // Le fournisseur conserve environ 30 jours de détail horaire.
    const range = spec.hourly
      ? { type: "unix_range", start: hourEnd - Math.min(days, 29) * 86_400, end: hourEnd }
      : { type: "date_range", since: day(Math.min(days, 364)), until: day(0) };
    const params = (wanted: string[]): [string, string][] => [
      ["aggregation_level", spec.aggregation], ["time_granularity", spec.hourly ? "hourly" : "daily"], ["time_ranges[]", JSON.stringify(range)],
      ...wanted.map(f => ["fields[]", f] as [string, string]), ...(spec.params ?? []),
    ];
    try {
      let data: Data[];
      // Les champs facultatifs sont abandonnés si l'API les refuse, sans perdre le rapport principal.
      try { data = await openaiInsights(key, params([...spec.fields, ...(spec.optional ?? [])])); }
      catch (e) { if ((e as { status?: number }).status !== 400 || !spec.optional?.length) throw e; data = await openaiInsights(key, params(spec.fields)); }
      for (const r of data) {
        const at = slot(r);
        if (!at.day) continue;
        const [id, name, campaign, extra] = spec.identify(r);
        const metric = (m: "impressions" | "clicks" | "spend") => spec.metric ? spec.metric(r, m) : num(r[m]);
        rows.push({
          platform: "chatgpt_ads", level: spec.level, entity_id: id || "compte", day: at.day, hour: spec.hourly ? at.hour : -1, entity_name: name || null, campaign_name: campaign,
          impressions: metric("impressions"), clicks: metric("clicks"), spend: metric("spend"), conversions: num(r.conversions),
          extra: { ...(extra ?? {}), ...(spec.hourly ? { fuseau: String(r.timezone || "Europe/Paris") } : {}) },
        });
      }
    } catch (e) { errors.push(`${spec.label} : ${(e as Error).message}`); }
  };
  const defined = (values: Record<string, unknown>) => Object.fromEntries(Object.entries(values).filter(([, v]) => v != null));

  const delivery = ["readable_time", "impressions", "clicks", "spend"];
  await run({ label: "Heure par heure", level: "campaign_hour", hourly: true, aggregation: "campaign", fields: ["campaign_id", "campaign_name", ...delivery], optional: ["timezone"],
    identify: r => [pick(r, "campaign_id"), pick(r, "campaign_name"), pick(r, "campaign_name") || null] });
  await run({ label: "Campagnes par jour", level: "campaign_day", aggregation: "campaign", fields: ["campaign_id", "campaign_name", ...delivery, "conversions"], optional: ["campaign.status", "campaign.budget.daily"],
    identify: r => [pick(r, "campaign_id"), pick(r, "campaign_name"), pick(r, "campaign_name") || null, defined({ statut: first(r, "campaign.status"), budget_jour: first(r, "campaign.budget.daily") })] });
  await run({ label: "Annonces par jour", level: "ad_day", aggregation: "ad", fields: ["ad_id", "ad_name", "campaign_name", ...delivery, "conversions"], optional: ["ad.status", "ad.review_status"],
    identify: r => [pick(r, "ad_id"), pick(r, "ad_name"), pick(r, "campaign_name") || null, defined({ statut: first(r, "ad.status"), validation: first(r, "ad.review_status") })] });

  for (const [segment, level, label, labelField] of [["country", "country_day", "Pays", "country.name"], ["platform", "device_day", "Appareils", "platform"]]) {
    await run({
      label, level, aggregation: "ad_account", params: [["segments[]", segment]],
      fields: ["readable_time", labelField, `${segment}.impressions`, `${segment}.clicks`, `${segment}.spend`],
      identify: r => { const name = String(first(r, labelField, `${segment}.name`, segment, `${segment}_type`) ?? ""); return [name, name, null]; },
      metric: (r, m) => num(first(r, m, `${segment}.${m}`)),
    });
  }

  let currency: string | null = null;
  try { const account = await openaiGet(key, "/ad_account"); currency = String(account.currency_code ?? account.currency ?? "") || null; } catch { /* facultatif */ }
  return { rows, errors, currency };
}

// ─── Google Ads (REST searchStream, requêtes GAQL) ───
type G = Record<string, any>; // deno-lint-ignore no-explicit-any

async function googleSearch(token: string, customer: string, query: string, loginCustomer?: string): Promise<G[]> {
  const response = await fetch(`${GOOGLE}/customers/${customer}/googleAds:searchStream`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(loginCustomer ? { "login-customer-id": loginCustomer } : {}) },
    body: JSON.stringify({ query }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = (Array.isArray(data) ? data[0] : data)?.error;
    throw new Error(error?.details?.[0]?.errors?.[0]?.message || error?.message || `HTTP ${response.status}`);
  }
  return (Array.isArray(data) ? data : [data]).flatMap((chunk: G) => chunk.results ?? []);
}

type Account = { id: string; login?: string; currency: string };

async function googleAccounts(token: string): Promise<Account[]> {
  const response = await fetch(`${GOOGLE}/customers:listAccessibleCustomers`, { headers: { Authorization: `Bearer ${token}` } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error?.message || `HTTP ${response.status}`);
  const accounts: Account[] = [];
  const failures: string[] = [];
  for (const resource of (data.resourceNames ?? []) as string[]) {
    const id = resource.split("/")[1];
    try {
      const [info] = await googleSearch(token, id, "SELECT customer.id, customer.manager, customer.currency_code FROM customer", id);
      if (!info?.customer?.manager) { accounts.push({ id, currency: info?.customer?.currencyCode ?? "EUR" }); continue; }
      const children = await googleSearch(token, id, "SELECT customer_client.id, customer_client.currency_code FROM customer_client WHERE customer_client.manager = false AND customer_client.status = 'ENABLED'", id);
      accounts.push(...children.map(c => ({ id: String(c.customerClient.id), login: id, currency: c.customerClient.currencyCode ?? "EUR" })));
    } catch (e) { failures.push((e as Error).message); }
  }
  if (!accounts.length) throw new Error(failures[0] ?? "Aucun compte Google Ads accessible avec ce compte Google.");
  return [...new Map(accounts.map(a => [a.id, a])).values()];
}

const METRICS = "metrics.impressions, metrics.clicks, metrics.cost_micros, metrics.conversions";

export async function googleReport(token: string, days: number): Promise<Report> {
  const rows: Row[] = [];
  const errors: string[] = [];
  const day = (offset: number) => new Date(Date.now() - offset * 86_400_000).toISOString().slice(0, 10);
  const between = (span: number) => `segments.date BETWEEN '${day(span)}' AND '${day(0)}'`;
  const accounts = await googleAccounts(token);

  type Spec = { label: string; level: string; query: string; identify: (r: G) => [string, string, string | null, Record<string, unknown>?] };
  const specs: Spec[] = [
    { label: "Heure par heure", level: "campaign_hour", query: `SELECT campaign.id, campaign.name, segments.date, segments.hour, ${METRICS} FROM campaign WHERE ${between(Math.min(days, 30))}`,
      identify: r => [String(r.campaign.id), r.campaign.name, r.campaign.name] },
    { label: "Campagnes par jour", level: "campaign_day", query: `SELECT campaign.id, campaign.name, campaign.status, campaign.advertising_channel_type, campaign_budget.amount_micros, segments.date, ${METRICS}, metrics.conversions_value FROM campaign WHERE ${between(days)}`,
      identify: r => [String(r.campaign.id), r.campaign.name, r.campaign.name, { statut: r.campaign.status, type: r.campaign.advertisingChannelType, budget_jour: num(r.campaignBudget?.amountMicros) / 1e6, valeur_conversions: num(r.metrics.conversionsValue) }] },
    { label: "Annonces par jour", level: "ad_day", query: `SELECT ad_group_ad.ad.id, ad_group_ad.ad.name, ad_group.name, campaign.name, segments.date, ${METRICS} FROM ad_group_ad WHERE ${between(days)}`,
      identify: r => [String(r.adGroupAd.ad.id), r.adGroupAd.ad.name || `Annonce ${r.adGroupAd.ad.id} (${r.adGroup.name})`, r.campaign.name] },
    { label: "Mots clés", level: "keyword_day", query: `SELECT ad_group.id, ad_group_criterion.criterion_id, ad_group_criterion.keyword.text, ad_group_criterion.keyword.match_type, ad_group_criterion.quality_info.quality_score, campaign.name, segments.date, ${METRICS} FROM keyword_view WHERE ${between(days)}`,
      identify: r => [`${r.adGroup.id}~${r.adGroupCriterion.criterionId}`, r.adGroupCriterion.keyword.text, r.campaign.name, { correspondance: r.adGroupCriterion.keyword.matchType, niveau_qualite: r.adGroupCriterion.qualityInfo?.qualityScore ?? null }] },
    { label: "Termes de recherche", level: "search_term_day", query: `SELECT search_term_view.search_term, campaign.id, campaign.name, segments.date, ${METRICS} FROM search_term_view WHERE ${between(days)}`,
      identify: r => [`${r.campaign.id}~${r.searchTermView.searchTerm}`.slice(0, 300), r.searchTermView.searchTerm, r.campaign.name] },
    { label: "Appareils", level: "device_day", query: `SELECT segments.device, segments.date, ${METRICS} FROM customer WHERE ${between(days)}`,
      identify: r => [r.segments.device, r.segments.device, null] },
  ];

  for (const account of accounts) {
    for (const spec of specs) {
      try {
        // Plusieurs lignes Google peuvent partager la même clé : elles sont additionnées.
        const merged = new Map<string, Row>();
        for (const r of await googleSearch(token, account.id, spec.query, account.login)) {
          const [id, name, campaign, extra] = spec.identify(r);
          const hour = spec.level === "campaign_hour" ? num(r.segments.hour) : -1;
          const key = `${id}|${r.segments.date}|${hour}`;
          const row = merged.get(key) ?? { platform: "google_ads" as const, level: spec.level, entity_id: id, day: r.segments.date, hour, entity_name: name, campaign_name: campaign, impressions: 0, clicks: 0, spend: 0, conversions: 0, extra: extra ?? {} };
          row.impressions += num(r.metrics.impressions);
          row.clicks += num(r.metrics.clicks);
          row.spend += num(r.metrics.costMicros) / 1e6;
          row.conversions += num(r.metrics.conversions);
          merged.set(key, row);
        }
        rows.push(...merged.values());
      } catch (e) { errors.push(`${spec.label} (compte ${account.id}) : ${(e as Error).message}`); }
    }
  }
  return { rows, errors, currency: accounts[0]?.currency ?? null };
}
