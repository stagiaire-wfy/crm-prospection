import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { internalCaller } from "../_shared/internal.ts";

// Données SEO de WebFitYou : connexion Google en lecture seule, puis export Search Console et Analytics.
// Déployée sans vérification de jeton à l'entrée (retour OAuth de Google) : chaque action POST vérifie la session.
const GA4_PROPERTY = "517092266";
const GSC_SITE = "sc-domain:webfityou.com";
const ACCOUNT_DOMAIN = "webfityou.com";
// Deux connexions distinctes, chacune limitée aux accès dont elle a besoin.
const SERVICES: Record<string, string[]> = {
  google_seo: ["https://www.googleapis.com/auth/analytics.readonly", "https://www.googleapis.com/auth/webmasters.readonly"],
  google_ads: ["https://www.googleapis.com/auth/adwords"],
};

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};
const respond = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const page = (message: string, status = 200) => new Response(message, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });

const redirectUri = () => `${Deno.env.get("SUPABASE_URL")}/functions/v1/google-seo`;
const clientId = () => Deno.env.get("GMAIL_CLIENT_ID") ?? "";
const clientSecret = () => Deno.env.get("GMAIL_CLIENT_SECRET") ?? "";
const database = () => createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });

async function tokenRequest(params: Record<string, string>) {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({ client_id: clientId(), client_secret: clientSecret(), ...params }),
  });
  return { ok: response.ok, data: await response.json().catch(() => ({})) };
}

// Retour de Google après consentement. Seul un `state` émis par un administrateur est accepté.
async function callback(url: URL) {
  const state = url.searchParams.get("state") ?? "";
  const code = url.searchParams.get("code") ?? "";
  if (!/^[a-f0-9]{64}$/.test(state)) return page("Lien invalide.", 400);
  const service = database();
  const { data: row } = await service.from("integration_connections").select("brand_id, service").eq("oauth_state", state).gt("state_expires_at", new Date().toISOString()).maybeSingle();
  if (!row) return page("Lien expiré. Relancez la connexion depuis le CRM.", 400);
  const target = () => ({ brand_id: row.brand_id, service: row.service });
  await service.from("integration_connections").update({ oauth_state: null, state_expires_at: null }).match(target());
  if (!code) return page("Connexion annulée. Rien n'a été enregistré.");

  const { ok, data } = await tokenRequest({ code, grant_type: "authorization_code", redirect_uri: redirectUri() });
  if (!ok || !data.refresh_token) return page("Google a refusé la connexion. Relancez-la depuis le CRM.", 400);
  const granted = String(data.scope ?? "").split(" ");
  if (!(SERVICES[row.service] ?? []).every(s => granted.includes(s))) return page("Tous les accès demandés doivent être cochés. Relancez la connexion.", 400);
  // Jeton d'identité reçu directement de Google : sert à vérifier le compte choisi.
  let email = "";
  try { email = String(JSON.parse(atob(String(data.id_token).split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).email ?? ""); } catch { /* absent */ }
  if (!email.endsWith(`@${ACCOUNT_DOMAIN}`)) return page(`Choisissez le compte @${ACCOUNT_DOMAIN}, puis relancez la connexion.`, 400);

  const { error } = await service.from("integration_connections").update({ secret: data.refresh_token, email, updated_at: new Date().toISOString() }).match(target());
  if (error) return page("Enregistrement impossible.", 500);
  return page("Google est connecté. Vous pouvez fermer cet onglet et revenir au CRM.");
}

type Sheet = { name: string; columns: string[]; rows: (string | number)[][] };

async function google(token: string, url: string, body?: unknown) {
  const response = await fetch(url, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error?.message || `HTTP ${response.status}`);
  return data;
}

const day = (offset: number) => new Date(Date.now() - offset * 86_400_000).toISOString().slice(0, 10);

async function searchConsole(token: string, name: string, dimensions: string[], labels: string[], startDate: string): Promise<Sheet> {
  const url = `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(GSC_SITE)}/searchAnalytics/query`;
  const rows: (string | number)[][] = [];
  for (let startRow = 0; startRow < 100_000; startRow += 25_000) {
    const data = await google(token, url, { startDate, endDate: day(0), dimensions, rowLimit: 25_000, startRow });
    const batch = (data.rows ?? []) as { keys: string[]; clicks: number; impressions: number; ctr: number; position: number }[];
    rows.push(...batch.map(r => [...r.keys, r.clicks, r.impressions, Math.round(r.ctr * 10_000) / 100, Math.round(r.position * 10) / 10]));
    if (batch.length < 25_000) break;
  }
  // Les tableaux sont triés par clics, sauf l'évolution quotidienne qui reste chronologique.
  if (dimensions[0] !== "date") rows.sort((a, b) => Number(b[dimensions.length]) - Number(a[dimensions.length]));
  return { name, columns: [...labels, "Clics", "Impressions", "CTR (%)", "Position moyenne"], rows };
}

async function analytics(token: string, name: string, dimensions: [string, string][], metrics: [string, string][], startDate: string): Promise<Sheet> {
  const data = await google(token, `https://analyticsdata.googleapis.com/v1beta/properties/${GA4_PROPERTY}:runReport`, {
    dateRanges: [{ startDate, endDate: "today" }],
    dimensions: dimensions.map(([n]) => ({ name: n })),
    metrics: metrics.map(([n]) => ({ name: n })),
    orderBys: [dimensions[0][0] === "date" ? { dimension: { dimensionName: "date" } } : { metric: { metricName: metrics[0][0] }, desc: true }],
    limit: 100_000,
  });
  const rows = ((data.rows ?? []) as { dimensionValues?: { value: string }[]; metricValues?: { value: string }[] }[]).map(r => [
    ...(r.dimensionValues ?? []).map((d, i) => dimensions[i][0] === "date" ? d.value.replace(/^(\d{4})(\d{2})(\d{2})$/, "$1-$2-$3") : d.value),
    ...(r.metricValues ?? []).map(m => Math.round(Number(m.value) * 10_000) / 10_000),
  ]);
  return { name, columns: [...dimensions.map(d => d[1]), ...metrics.map(m => m[1])], rows };
}

const HISTORY_DAYS = 487; // 16 mois, le maximum conservé par Search Console

async function totalsOf(token: string, startDate: string, errors: string[]) {
  const totals: Record<string, number> = {};
  try {
    const gsc = await google(token, `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(GSC_SITE)}/searchAnalytics/query`, { startDate, endDate: day(0) });
    const row = gsc.rows?.[0] ?? { clicks: 0, impressions: 0, ctr: 0, position: 0 };
    Object.assign(totals, { clicks: row.clicks, impressions: row.impressions, ctr: Math.round(row.ctr * 10_000) / 100, position: Math.round(row.position * 10) / 10 });
  } catch (error) { errors.push(`Totaux Search Console : ${(error as Error).message}`); }
  try {
    const names = ["sessions", "totalUsers", "screenPageViews", "keyEvents"];
    const ga = await google(token, `https://analyticsdata.googleapis.com/v1beta/properties/${GA4_PROPERTY}:runReport`, { dateRanges: [{ startDate, endDate: "today" }], metrics: names.map(name => ({ name })) });
    names.forEach((name, i) => { totals[name] = Number(ga.rows?.[0]?.metricValues?.[i]?.value ?? 0); });
  } catch (error) { errors.push(`Totaux Analytics : ${(error as Error).message}`); }
  return totals;
}

async function exportData(token: string, days: number) {
  const startDate = day(days - 1);
  const historyStart = day(HISTORY_DAYS);
  const traffic: [string, string][] = [["sessions", "Sessions"], ["totalUsers", "Utilisateurs"], ["newUsers", "Nouveaux utilisateurs"], ["screenPageViews", "Pages vues"], ["engagementRate", "Taux d'engagement"], ["averageSessionDuration", "Durée moyenne (s)"], ["keyEvents", "Événements clés"]];
  const reports: [string, () => Promise<Sheet>][] = [
    ["GSC par jour", () => searchConsole(token, "GSC par jour", ["date"], ["Date"], historyStart)],
    ["GSC requêtes", () => searchConsole(token, "GSC requêtes", ["query"], ["Requête"], startDate)],
    ["GSC pages", () => searchConsole(token, "GSC pages", ["page"], ["Page"], startDate)],
    ["GSC requêtes par page", () => searchConsole(token, "GSC requêtes par page", ["query", "page"], ["Requête", "Page"], startDate)],
    ["GSC pays", () => searchConsole(token, "GSC pays", ["country"], ["Pays"], startDate)],
    ["GSC appareils", () => searchConsole(token, "GSC appareils", ["device"], ["Appareil"], startDate)],
    ["GSC sitemaps", async () => {
      const data = await google(token, `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(GSC_SITE)}/sitemaps`);
      return {
        name: "GSC sitemaps", columns: ["Sitemap", "Dernier envoi", "Dernière lecture", "Erreurs", "Avertissements"],
        rows: ((data.sitemap ?? []) as Record<string, string>[]).map(s => [s.path ?? "", s.lastSubmitted ?? "", s.lastDownloaded ?? "", Number(s.errors ?? 0), Number(s.warnings ?? 0)]),
      };
    }],
    ["GA4 par jour", () => analytics(token, "GA4 par jour", [["date", "Date"]], traffic, historyStart)],
    ["GA4 canaux", () => analytics(token, "GA4 canaux", [["sessionDefaultChannelGroup", "Canal"]], traffic, startDate)],
    ["GA4 sources", () => analytics(token, "GA4 sources", [["sessionSourceMedium", "Source / support"]], traffic, startDate)],
    ["GA4 pages", () => analytics(token, "GA4 pages", [["pagePath", "Page"], ["pageTitle", "Titre"]], [["screenPageViews", "Pages vues"], ["totalUsers", "Utilisateurs"], ["userEngagementDuration", "Durée d'engagement (s)"], ["keyEvents", "Événements clés"]], startDate)],
    ["GA4 pages d'entrée", () => analytics(token, "GA4 pages d'entrée", [["landingPage", "Page d'entrée"]], traffic, startDate)],
    ["GA4 pays", () => analytics(token, "GA4 pays", [["country", "Pays"]], traffic, startDate)],
    ["GA4 appareils", () => analytics(token, "GA4 appareils", [["deviceCategory", "Appareil"]], traffic, startDate)],
    ["GA4 événements", () => analytics(token, "GA4 événements", [["eventName", "Événement"]], [["eventCount", "Nombre"], ["totalUsers", "Utilisateurs"]], startDate)],
  ];
  const sheets: Sheet[] = [];
  const errors: string[] = [];
  // Un rapport en échec n'empêche pas les autres.
  for (const [name, run] of reports) {
    try { sheets.push(await run()); }
    catch (error) { errors.push(`${name} : ${(error as Error).message}`); }
  }
  const totals = await totalsOf(token, startDate, errors);
  return { sheets, errors, totals, startDate, endDate: day(0), site: GSC_SITE, property: GA4_PROPERTY };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders });
  try {
    if (req.method === "GET") return await callback(new URL(req.url));
    if (req.method !== "POST") return respond({ error: "Méthode non autorisée." }, 405);

    const service = database();
    const internal = internalCaller(req); // API des agents
    let brandId = internal?.brandId ?? "";
    if (!internal) {
      const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
      const { data: { user }, error: authError } = await service.auth.getUser(token);
      if (authError || !user) return respond({ error: "Session invalide." }, 401);
      const { data: profile } = await service.from("profiles").select("active, role, active_brand_id").eq("id", user.id).maybeSingle();
      if (!profile?.active || profile.role !== "admin") return respond({ error: "Réservé aux administrateurs." }, 403);
      brandId = String(profile.active_brand_id);
      const { data: membership } = await service.from("profile_brands").select("brand_id").eq("profile_id", user.id).eq("brand_id", brandId).maybeSingle();
      if (!membership) return respond({ error: "Aucun accès à cet espace." }, 403);
    }
    const { data: brand } = await service.from("brands").select("code").eq("id", brandId).eq("active", true).maybeSingle();
    if (brand?.code !== "webfityou") return respond({ error: "Les données SEO sont disponibles dans l'espace WebFitYou." }, 403);

    const body = await req.json() as Record<string, unknown>;
    if (internal && body.action !== "export") return respond({ error: "Action non autorisée aux agents." }, 403);
    const name = String(body.service || "google_seo");
    if (!SERVICES[name]) return respond({ error: "Service inconnu." }, 400);
    const { data: connection, error: readError } = await service.from("integration_connections").select("secret, email").match({ brand_id: brandId, service: name }).maybeSingle();
    if (readError) return respond({ error: "La base n'est pas à jour (migration à appliquer)." }, 500);

    switch (String(body.action || "")) {
      case "status":
        return respond({ connected: Boolean(connection?.secret), email: connection?.email ?? null });

      case "connect": {
        if (!clientId() || !clientSecret()) return respond({ error: "Client Google non configuré." }, 400);
        const state = [...crypto.getRandomValues(new Uint8Array(32))].map(b => b.toString(16).padStart(2, "0")).join("");
        const { error } = await service.from("integration_connections").upsert({ brand_id: brandId, service: name, oauth_state: state, state_expires_at: new Date(Date.now() + 10 * 60_000).toISOString() }, { onConflict: "brand_id,service" });
        if (error) return respond({ error: error.message }, 500);
        const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
        url.search = new URLSearchParams({
          client_id: clientId(), redirect_uri: redirectUri(), response_type: "code", scope: ["openid", "email", ...SERVICES[name]].join(" "),
          access_type: "offline", prompt: "consent", hd: ACCOUNT_DOMAIN, state,
        }).toString();
        return respond({ url: url.toString() });
      }

      case "export": {
        if (name !== "google_seo") return respond({ error: "Export réservé aux données SEO." }, 400);
        if (!connection?.secret) return respond({ error: "Google n'est pas encore connecté.", code: "not_connected" }, 400);
        const { ok, data } = await tokenRequest({ refresh_token: String(connection.secret), grant_type: "refresh_token" });
        if (!ok) return respond({ error: "L'accès Google a expiré. Reconnectez Google.", code: "not_connected" }, 400);
        const days = Math.min(HISTORY_DAYS, Math.max(7, Math.round(Number(body.days) || 28)));
        const result = await exportData(String(data.access_token), days);
        if (!result.sheets.length) return respond(result);
        // Chaque tirage est enregistré avec sa date pour pouvoir comparer.
        const { data: saved, error } = await service.from("seo_snapshots").insert({
          brand_id: brandId, kind: "google_seo", period_start: result.startDate, period_end: result.endDate, totals: result.totals, sheets: result.sheets,
        }).select("id, pulled_at").single();
        if (error) result.errors.push(`Enregistrement du tirage : ${error.message}`);
        return respond({ ...result, id: saved?.id ?? null, pulledAt: saved?.pulled_at ?? null });
      }

      default:
        return respond({ error: "Action inconnue." }, 400);
    }
  } catch (error) {
    return respond({ error: (error as Error).message }, 500);
  }
});
