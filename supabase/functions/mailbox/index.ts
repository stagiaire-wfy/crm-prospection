import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { gmailApi, sendEmailViaGmail } from "../_shared/gmail.ts";

// Mode « boîte mail » : lire les conversations Gmail d'un espace, répondre ou écrire manuellement.
// Réservé aux rôles admin et éditeur (la boîte contient des échanges privés).
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};
const respond = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

type Header = { name: string; value: string };
type Part = { mimeType?: string; body?: { data?: string }; parts?: Part[]; filename?: string };
type GmailMessage = { id: string; threadId: string; labelIds?: string[]; snippet?: string; internalDate?: string; payload?: Part & { headers?: Header[] } };
type GmailThread = { id: string; messages?: GmailMessage[] };

const header = (message: GmailMessage, name: string) => message.payload?.headers?.find(h => h.name.toLowerCase() === name.toLowerCase())?.value ?? "";
const decode = (data = "") => { try { return new TextDecoder().decode(Uint8Array.from(atob(data.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0))); } catch { return ""; } };
const findPart = (part: Part | undefined, type: string): string => {
  if (!part) return "";
  if (part.mimeType === type && part.body?.data) return decode(part.body.data);
  for (const child of part.parts ?? []) { const found = findPart(child, type); if (found) return found; }
  return "";
};
const esc = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders });
  if (req.method !== "POST") return respond({ error: "Methode non autorisee." }, 405);

  try {
    const service = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: { user }, error: authError } = await service.auth.getUser(token);
    if (authError || !user) return respond({ error: "Session invalide." }, 401);

    const { data: profile } = await service.from("profiles").select("active, role, active_brand_id").eq("id", user.id).maybeSingle();
    if (!profile?.active || !["admin", "editor"].includes(String(profile.role))) return respond({ error: "Accès réservé aux administrateurs et éditeurs." }, 403);

    const body = await req.json() as Record<string, unknown>;
    const action = String(body.action || "");
    const { data: memberships } = await service.from("profile_brands").select("brand_id").eq("profile_id", user.id);
    const brandIds = (memberships || []).map(m => String(m.brand_id));
    const brandId = brandIds.includes(String(profile.active_brand_id)) ? String(profile.active_brand_id) : brandIds[0];
    if (!brandId) return respond({ error: "Aucun espace de marque accessible." }, 403);
    const { data: brand } = await service.from("brands").select("*").eq("id", brandId).eq("active", true).maybeSingle();
    if (!brand) return respond({ error: "Espace de marque inactif." }, 403);

    // Boîte utilisée : expéditeur Gmail de l'espace (ou celui demandé pour Epiderme AI).
    let account = { code: String(brand.code), from_name: String(brand.from_name), from_email: String(brand.from_email), secret: "GMAIL", provider: String(brand.email_provider) };
    if (brand.code === "epiderme_ai") {
      let query = service.from("brand_email_senders").select("*").eq("brand_id", brandId).eq("active", true);
      query = body.sender_code ? query.eq("code", String(body.sender_code)) : query.eq("provider", "gmail");
      const { data: sender } = await query.limit(1).maybeSingle();
      if (!sender) return respond({ error: "Aucune boîte Gmail configurée pour cet espace.", code: "not_configured" }, 400);
      account = { code: sender.code, from_name: sender.from_name, from_email: sender.from_email, secret: String(sender.secret_name), provider: String(sender.provider) };
    }
    if (account.provider !== "gmail") return respond({ error: "La boîte mail n'est disponible que pour les espaces Gmail.", code: "not_gmail" }, 400);

    const fail = (error: unknown) => {
      const e = error as Error & { status?: number };
      const msg = e.message || "Erreur inconnue";
      const code = /non configuré/.test(msg) ? "not_configured" : (e.status === 403 || /insufficient|scope/i.test(msg)) ? "missing_scope" : "error";
      return respond({ error: msg, code }, code === "error" ? 500 : 400);
    };

    if (action === "status") {
      try {
        const profileInfo = await gmailApi<{ emailAddress: string }>(account.secret, "profile");
        return respond({ connected: true, email: profileInfo.emailAddress, name: account.from_name });
      } catch (e) { return fail(e); }
    }

    if (action === "list") {
      try {
        const folder = body.folder === "sent" ? "SENT" : "INBOX";
        const q = String(body.q || "").slice(0, 200);
        const list = await gmailApi<{ threads?: { id: string }[] }>(account.secret, "threads", { labelIds: [folder], maxResults: "25", ...(q ? { q } : {}) });
        const threads = await Promise.all((list.threads ?? []).map(t => gmailApi<GmailThread>(account.secret, `threads/${t.id}`, { format: "metadata", metadataHeaders: ["From", "To", "Subject", "Date"] })));
        return respond({
          email: account.from_email,
          threads: threads.map(t => {
            const messages = t.messages ?? [];
            const last = messages[messages.length - 1];
            return {
              id: t.id, count: messages.length,
              subject: header(messages[0], "Subject") || "(sans objet)",
              from: header(last, "From"), to: header(last, "To"),
              snippet: last?.snippet ?? "", date: last?.internalDate ? new Date(Number(last.internalDate)).toISOString() : null,
              unread: messages.some(m => m.labelIds?.includes("UNREAD")),
            };
          }).sort((a, b) => String(b.date).localeCompare(String(a.date))),
        });
      } catch (e) { return fail(e); }
    }

    if (action === "thread") {
      try {
        const id = String(body.id || "");
        if (!/^[A-Za-z0-9]+$/.test(id)) return respond({ error: "Identifiant invalide." }, 400);
        const t = await gmailApi<GmailThread>(account.secret, `threads/${id}`, { format: "full" });
        return respond({
          id: t.id, email: account.from_email,
          messages: (t.messages ?? []).map(m => ({
            id: m.id, from: header(m, "From"), to: header(m, "To"), date: m.internalDate ? new Date(Number(m.internalDate)).toISOString() : null,
            subject: header(m, "Subject"), messageId: header(m, "Message-ID") || header(m, "Message-Id"), references: header(m, "References"),
            html: findPart(m.payload, "text/html"), text: findPart(m.payload, "text/plain") || m.snippet || "",
          })),
        });
      } catch (e) { return fail(e); }
    }

    if (action === "send") {
      const to = String(body.to || "").trim();
      const subject = String(body.subject || "").trim();
      const text = String(body.text || "").trim();
      if (!to || !subject || !text) return respond({ error: "Destinataire, objet et message sont obligatoires." }, 400);
      const { data: optedOut } = await service.from("contacts").select("id").eq("brand_id", brandId).ilike("email", to).not("email_opted_out_at", "is", null).limit(1).maybeSingle();
      if (optedOut) return respond({ error: "Ce contact s'est désinscrit des emails de cet espace." }, 409);
      try {
        const html = `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.5">${esc(text).replace(/\n/g, "<br>")}</div>`;
        const sent = await sendEmailViaGmail({
          to, subject, html, text, fromName: account.from_name, fromEmail: account.from_email, credentialPrefix: account.secret,
          threadId: body.threadId ? String(body.threadId) : undefined,
          inReplyTo: body.inReplyTo ? String(body.inReplyTo) : undefined,
          references: body.references ? String(body.references) : undefined,
        });
        const { data: contact } = await service.from("contacts").select("id").eq("brand_id", brandId).ilike("email", to).limit(1).maybeSingle();
        if (contact) {
          const now = new Date().toISOString();
          await service.from("interactions").insert({ contact_id: contact.id, user_id: user.id, type: "Email", date_heure: now, duree: 0, resultat: "Envoyé", notes: `[${body.threadId ? "Réponse" : "Email"} manuel] ${subject} - GMAIL #${sent.id}`, brand_id: brandId });
          await service.from("contacts").update({ derniere_interaction: now }).eq("id", contact.id);
        }
        return respond({ success: true, id: sent.id, threadId: sent.threadId, recorded: Boolean(contact) });
      } catch (e) { return fail(e); }
    }

    return respond({ error: "Action inconnue." }, 400);
  } catch (err) {
    return respond({ error: (err as Error).message }, 500);
  }
});
