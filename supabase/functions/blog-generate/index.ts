import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

// Envoie un brouillon (blog_drafts) au workflow n8n de génération d'article puis enregistre la réponse.
// Secrets requis : N8N_BLOG_WEBHOOK_URL, N8N_BLOG_WEBHOOK_KEY (valeur de l'en-tête d'authentification),
// et optionnellement N8N_BLOG_WEBHOOK_HEADER (par défaut « Authorization »).
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};
const respond = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders });
  if (req.method !== "POST") return respond({ error: "Methode non autorisee." }, 405);

  const service = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
  let draftId = "";
  try {
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: { user } } = await service.auth.getUser(token);
    if (!user) return respond({ error: "Session invalide." }, 401);
    const { data: profile } = await service.from("profiles").select("active, role").eq("id", user.id).maybeSingle();
    if (!profile?.active || profile.role !== "admin") return respond({ error: "Réservé aux administrateurs." }, 403);

    draftId = String((await req.json()).draft_id || "");
    const { data: draft } = await service.from("blog_drafts").select("*").eq("id", draftId).maybeSingle();
    if (!draft) return respond({ error: "Brouillon introuvable." }, 404);

    const url = Deno.env.get("N8N_BLOG_WEBHOOK_URL");
    const key = Deno.env.get("N8N_BLOG_WEBHOOK_KEY");
    if (!url || !key) {
      await service.from("blog_drafts").update({ statut: "erreur", erreur: "Webhook n8n non configuré (secrets N8N_BLOG_WEBHOOK_URL et N8N_BLOG_WEBHOOK_KEY).", updated_at: new Date().toISOString() }).eq("id", draftId);
      return respond({ error: "not_configured" }, 400);
    }

    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", [Deno.env.get("N8N_BLOG_WEBHOOK_HEADER") || "Authorization"]: key },
      body: JSON.stringify({ sujet: draft.sujet, mots_cles: draft.mots_cles, categorie: draft.categorie, ton: draft.ton, longueur: draft.longueur }),
      signal: AbortSignal.timeout(150_000),
    });
    const result = await response.json().catch(() => ({}));
    const ok = response.ok && result?.ok === true;
    await service.from("blog_drafts").update(ok
      ? { statut: "a_relire", article: result, erreur: null, updated_at: new Date().toISOString() }
      : { statut: "erreur", erreur: String(result?.error || result?.message || `HTTP ${response.status}`).slice(0, 500), updated_at: new Date().toISOString() }).eq("id", draftId);
    return respond(ok ? { success: true } : { error: result?.error || `HTTP ${response.status}` }, ok ? 200 : 502);
  } catch (e) {
    if (draftId) await service.from("blog_drafts").update({ statut: "erreur", erreur: (e as Error).message.slice(0, 500), updated_at: new Date().toISOString() }).eq("id", draftId);
    return respond({ error: (e as Error).message }, 500);
  }
});
