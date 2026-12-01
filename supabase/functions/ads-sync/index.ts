import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { internalCaller } from "../_shared/internal.ts";
import { chatgptReport, googleReport, openaiGet, type Report } from "./sources.ts";

// Pilotage publicitaire de WebFitYou : enregistre les statistiques détaillées dans ads_stats.
// Réservé aux administrateurs. La clé ChatGPT Ads ne repart jamais vers le navigateur.
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};
const respond = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders });
  if (req.method !== "POST") return respond({ error: "Méthode non autorisée." }, 405);
  try {
    const service = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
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
    if (brand?.code !== "webfityou") return respond({ error: "Le pilotage publicitaire est disponible dans l'espace WebFitYou." }, 403);

    const body = await req.json() as Record<string, unknown>;
    if (internal && body.action !== "sync") return respond({ error: "Action non autorisée aux agents." }, 403);
    const { data: connections, error: readError } = await service.from("integration_connections").select("service, secret, email, info").eq("brand_id", brandId);
    if (readError) return respond({ error: "La base de données n'est pas à jour : la migration doit être appliquée." }, 500);
    const of = (name: string) => connections?.find(c => c.service === name);
    const save = (name: string, values: Record<string, unknown>) =>
      service.from("integration_connections").upsert({ brand_id: brandId, service: name, updated_at: new Date().toISOString(), ...values }, { onConflict: "brand_id,service" });

    switch (String(body.action || "")) {
      case "status": {
        const describe = (name: string) => ({ connected: Boolean(of(name)?.secret), email: of(name)?.email ?? null, ...(of(name)?.info as Record<string, unknown> ?? {}) });
        return respond({ chatgpt_ads: describe("chatgpt_ads"), google_ads: describe("google_ads") });
      }

      case "save_key": {
        const key = String(body.key || "").trim();
        if (key.length < 20 || /\s/.test(key)) return respond({ error: "Cette clé ne semble pas valide." }, 400);
        // La clé n'est enregistrée que si l'API l'accepte.
        try { await openaiGet(key, "/ad_account/insights", [["aggregation_level", "ad_account"], ["time_granularity", "none"], ["limit", "1"]]); }
        catch (e) { return respond({ error: `ChatGPT Ads refuse cette clé : ${(e as Error).message}` }, 400); }
        const { error } = await save("chatgpt_ads", { secret: key });
        return error ? respond({ error: error.message }, 500) : respond({ success: true });
      }

      case "sync": {
        const platform = body.platform === "google_ads" ? "google_ads" : "chatgpt_ads";
        const connection = of(platform);
        if (!connection?.secret) return respond({ error: "Cette plateforme n'est pas encore connectée." }, 400);
        const days = Math.min(364, Math.max(1, Math.round(Number(body.days) || 30)));
        let report: Report;
        if (platform === "chatgpt_ads") report = await chatgptReport(String(connection.secret), days);
        else {
          const response = await fetch("https://oauth2.googleapis.com/token", {
            method: "POST",
            body: new URLSearchParams({ client_id: Deno.env.get("GMAIL_CLIENT_ID") ?? "", client_secret: Deno.env.get("GMAIL_CLIENT_SECRET") ?? "", refresh_token: String(connection.secret), grant_type: "refresh_token" }),
          });
          const data = await response.json().catch(() => ({}));
          if (!data.access_token) return respond({ error: "L'accès Google Ads a expiré. Reconnectez-le." }, 400);
          report = await googleReport(String(data.access_token), days);
        }

        const synced_at = new Date().toISOString();
        const unique = [...new Map(report.rows.map(r => [`${r.level}|${r.entity_id}|${r.day}|${r.hour}`, { ...r, brand_id: brandId, synced_at }])).values()];
        // Les ventilations par pays et appareil sont remplacées sur la période relue : leurs libellés peuvent changer.
        for (const level of ["country_day", "device_day"]) {
          const fresh = unique.filter(r => r.level === level).map(r => r.day).sort();
          if (!fresh.length) continue;
          const { error } = await service.from("ads_stats").delete().match({ brand_id: brandId, platform, level }).gte("day", fresh[0]);
          if (error) return respond({ error: `Enregistrement : ${error.message}` }, 500);
        }
        for (let i = 0; i < unique.length; i += 500) {
          const { error } = await service.from("ads_stats").upsert(unique.slice(i, i + 500), { onConflict: "brand_id,platform,level,entity_id,day,hour" });
          if (error) return respond({ error: `Enregistrement : ${error.message}` }, 500);
        }
        // Une synchronisation entièrement en échec ne compte pas comme à jour.
        if (unique.length || !report.errors.length) {
          const info = { ...(connection.info as Record<string, unknown> ?? {}), last_sync: synced_at, ...(report.currency ? { currency: report.currency } : {}) };
          await service.from("integration_connections").update({ info }).match({ brand_id: brandId, service: platform });
        }
        return respond({ saved: unique.length, errors: report.errors });
      }

      default:
        return respond({ error: "Action inconnue." }, 400);
    }
  } catch (error) {
    return respond({ error: (error as Error).message }, 500);
  }
});
