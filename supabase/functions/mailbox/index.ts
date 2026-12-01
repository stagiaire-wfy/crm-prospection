import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { gmailApi, htmlToText, isGmailQuota, parseAddressList, sendEmailViaGmail } from "../_shared/gmail.ts";
import { aiSettings, rewriteDraft, suggestReplies } from "./ai.ts";
import { internalCaller } from "../_shared/internal.ts";
import { contactChanges, type Existing, findExisting, type Lead, mergeLeads, newContact, parseLead, SOURCES } from "./leads.ts";

// Mode « boîte mail » : lire, classer et envoyer les mails Gmail d'un espace.
// Réservé aux rôles admin et éditeur (la boîte contient des échanges privés).
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};
const respond = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

type Header = { name: string; value: string };
type Part = { mimeType?: string; filename?: string; headers?: Header[]; body?: { data?: string; attachmentId?: string; size?: number }; parts?: Part[] };
type GmailMessage = { id: string; threadId: string; labelIds?: string[]; snippet?: string; internalDate?: string; payload?: Part };
type GmailThread = { id: string; messages?: GmailMessage[] };
type GmailLabel = { id: string; name: string; type: "system" | "user"; threadsUnread?: number; threadsTotal?: number; color?: { backgroundColor?: string } };

const SYSTEM_LABELS = ["INBOX", "STARRED", "SENT", "DRAFT", "SPAM", "TRASH"];
const MAX_INLINE_BYTES = 3 * 1024 * 1024;
// Mails lus au maximum par synchronisation : 60 unités chacun, pour 6 000 par minute autorisées.
const INBOUND_BATCH = 60;

const partHeader = (part: Part | undefined, name: string) => part?.headers?.find(h => h.name.toLowerCase() === name.toLowerCase())?.value ?? "";
const header = (message: GmailMessage | undefined, name: string) => partHeader(message?.payload, name);
const isoDate = (message: GmailMessage | undefined) => message?.internalDate ? new Date(Number(message.internalDate)).toISOString() : null;
const base64 = (data = "") => data.replace(/-/g, "+").replace(/_/g, "/");
const bytesOf = (data = "") => Uint8Array.from(atob(base64(data)), c => c.charCodeAt(0));
const decode = (data = "", contentType = "") => {
  try {
    const bytes = bytesOf(data);
    try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
    catch { return new TextDecoder(contentType.match(/charset="?([\w-]+)/i)?.[1] || "utf-8").decode(bytes); }
  } catch { return ""; }
};
const esc = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const flatten = (part: Part | undefined): Part[] => part ? [part, ...(part.parts ?? []).flatMap(flatten)] : [];

// Exécute les appels par petits lots pour rester sous le quota Gmail.
async function pooled<T, R>(items: T[], task: (item: T) => Promise<R>, size = 8): Promise<R[]> {
  const results: R[] = [];
  for (let i = 0; i < items.length; i += size) results.push(...await Promise.all(items.slice(i, i + size).map(task)));
  return results;
}

const isId = (value: unknown): value is string => typeof value === "string" && /^[A-Za-z0-9_-]{1,512}$/.test(value);
const idList = (value: unknown) => (Array.isArray(value) ? value.filter(isId) : []).slice(0, 100);
const fail400 = (message: string) => Object.assign(new Error(message), { status: 400 });
const labelName = (value: unknown) => {
  const name = String(value || "").split("/").map(s => s.trim()).filter(Boolean).join("/");
  if (!name || name.length > 225) throw fail400("Nom de dossier invalide.");
  return name;
};

const listLabels = async (secret: string) => (await gmailApi<{ labels?: GmailLabel[] }>(secret, "labels")).labels ?? [];

async function attachmentData(secret: string, messageId: string, attachmentId: string) {
  const result = await gmailApi<{ data?: string }>(secret, `messages/${messageId}/attachments/${attachmentId}`);
  return result.data ?? "";
}

async function bodyOf(secret: string, message: GmailMessage, mimeType: string) {
  const part = flatten(message.payload).find(p => p.mimeType === mimeType && !p.filename && (p.body?.data || p.body?.attachmentId));
  if (!part) return "";
  const data = part.body!.data ?? await attachmentData(secret, message.id, part.body!.attachmentId!);
  return decode(data, partHeader(part, "Content-Type"));
}

async function fullMessage(secret: string, message: GmailMessage) {
  let html = await bodyOf(secret, message, "text/html");
  const text = await bodyOf(secret, message, "text/plain");
  const files = flatten(message.payload).filter(p => p.body?.attachmentId && p.filename !== undefined && (p.filename || partHeader(p, "Content-ID")));
  // Images intégrées au corps (cid:) : remplacées par leur contenu pour s'afficher.
  const inline = new Set<Part>();
  let budget = MAX_INLINE_BYTES;
  for (const part of files) {
    const cid = partHeader(part, "Content-ID").replace(/[<>]/g, "");
    if (!cid || !html.includes(`cid:${cid}`) || !part.mimeType?.startsWith("image/") || (part.body?.size ?? 0) > budget) continue;
    budget -= part.body?.size ?? 0;
    const data = await attachmentData(secret, message.id, part.body!.attachmentId!);
    html = html.split(`cid:${cid}`).join(`data:${part.mimeType};base64,${base64(data)}`);
    inline.add(part);
  }
  return {
    id: message.id,
    from: header(message, "From"), to: header(message, "To"), cc: header(message, "Cc"), replyTo: header(message, "Reply-To"),
    date: isoDate(message), subject: header(message, "Subject"),
    messageId: header(message, "Message-ID"), references: header(message, "References"),
    html, text: text || (html ? "" : message.snippet ?? ""), snippet: message.snippet ?? "",
    unread: Boolean(message.labelIds?.includes("UNREAD")),
    attachments: files.filter(p => p.filename && !inline.has(p)).map(p => ({ id: p.body!.attachmentId!, filename: p.filename!, mimeType: p.mimeType || "application/octet-stream", size: p.body?.size ?? 0 })),
  };
}

// Texte d'une conversation, tel que transmis à l'assistant IA.
async function extractThread(secret: string, id: string) {
  const thread = await gmailApi<GmailThread>(secret, `threads/${id}`, { format: "full" });
  const messages = await pooled(thread.messages ?? [], async m => ({
    from: header(m, "From"), date: isoDate(m),
    text: await bodyOf(secret, m, "text/plain") || htmlToText(await bodyOf(secret, m, "text/html")) || m.snippet || "",
  }), 4);
  return { subject: header(thread.messages?.[0], "Subject"), messages };
}

function summary(thread: GmailThread) {
  const messages = thread.messages ?? [];
  const first = messages[0];
  const last = messages[messages.length - 1];
  return {
    id: thread.id, count: messages.length,
    subject: header(first, "Subject") || "(sans objet)",
    from: header(last, "From"), to: header(last, "To"),
    participants: [...new Set(messages.map(m => header(m, "From")))],
    snippet: last?.snippet ?? "", date: isoDate(last),
    unread: messages.some(m => m.labelIds?.includes("UNREAD")),
    starred: messages.some(m => m.labelIds?.includes("STARRED")),
    hasAttachment: messages.some(m => /multipart\/mixed/i.test(header(m, "Content-Type"))),
    labelIds: [...new Set(messages.flatMap(m => m.labelIds ?? []))],
  };
}

// Importe dans les contacts les prospects des dossiers « inbound » de la boîte.
// Relançable sans risque : une personne déjà présente n'est jamais créée deux fois.
// deno-lint-ignore no-explicit-any
async function syncInbound(service: SupabaseClient<any, "public", "public", any, any>, secret: string, ownEmail: string, brandId: string, userId: string) {
  const labels = await listLabels(secret);
  const result = { folders: [] as string[], mails: 0, read: 0, pending: 0, people: 0, created: 0, updated: 0, unchanged: 0, ignored: [] as string[], errors: [] as string[] };
  const ownDomain = ownEmail.split("@")[1] ?? "";

  const contacts: Existing[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await service.from("contacts").select("id, email, telephone, entreprise, site_web, secteur_activite, origine, canal, tags, notes_entreprise").eq("brand_id", brandId).order("id").range(from, from + 999);
    if (error) throw new Error(error.message);
    contacts.push(...(data ?? []) as Existing[]);
    if ((data ?? []).length < 1000) break;
  }

  // Les mails déjà importés sont repérés par leur référence dans la fiche : ils ne sont pas relus.
  const known = new Set(contacts.flatMap(c => [...(c.notes_entreprise ?? "").matchAll(/\(réf\. ([A-Za-z0-9_-]+)\)/g)].map(m => m[1])));
  let budget = INBOUND_BATCH;

  for (const source of SOURCES) {
    const label = labels.find(l => l.name === source.label) ?? labels.find(l => source.match.test(l.name));
    if (!label) continue;
    result.folders.push(label.name);

    const listed: { id: string; threadId: string }[] = [];
    let pageToken = "";
    do {
      const list = await gmailApi<{ messages?: { id: string; threadId: string }[]; nextPageToken?: string }>(secret, "messages", { labelIds: [label.id], maxResults: "500", ...(pageToken ? { pageToken } : {}) });
      listed.push(...(list.messages ?? []));
      pageToken = list.nextPageToken ?? "";
    } while (pageToken && listed.length < 5000);

    const fresh = listed.filter(m => !known.has(m.id));
    const batch = fresh.slice(0, budget);
    budget -= batch.length;
    const knownThreads = new Set(listed.filter(m => known.has(m.id)).map(m => m.threadId));

    // Un échec isolé (quota) n'annule pas les mails déjà lus : le reste sera repris au clic suivant.
    let failure: Error | null = null;
    const read = (await pooled(batch, async item => {
      try {
        const m = await gmailApi<GmailMessage>(secret, `messages/${item.id}`, { format: "full" });
        const lead = parseLead({
          ref: m.id, subject: header(m, "Subject"), from: header(m, "From"), date: isoDate(m) ?? new Date().toISOString(),
          html: await bodyOf(secret, m, "text/html"), text: await bodyOf(secret, m, "text/plain"),
        }, ownDomain);
        return { threadId: item.threadId, subject: header(m, "Subject") || "(sans objet)", lead };
      } catch (error) {
        failure = error as Error;
        return null;
      }
    }, 3)).filter(r => r !== null);
    if (failure && !read.length) throw failure;

    result.mails += listed.length;
    result.read += read.length;
    result.pending += fresh.length - read.length;

    // Par conversation : les formulaires priment ; les réponses échangées ne sont pas de nouvelles demandes.
    const leads: Lead[] = [];
    for (const threadId of new Set(read.map(r => r.threadId))) {
      const items = read.filter(r => r.threadId === threadId);
      const parsed = items.flatMap(r => r.lead ? [r.lead] : []);
      const forms = parsed.filter(l => l.requests[0].type !== "Email direct");
      if (forms.length) leads.push(...forms);
      else if (!knownThreads.has(threadId)) {
        if (parsed.length) leads.push(parsed[0]);
        else result.ignored.push(items[0].subject);
      }
    }

    const people = mergeLeads(leads);
    result.people += people.length;
    for (const lead of people) {
      const name = [lead.prenom, lead.nom].filter(Boolean).join(" ") || lead.email;
      const existing = findExisting(lead, contacts);
      if (!existing) {
        const record = newContact(lead, source.canal);
        const { data, error } = await service.from("contacts").insert({ ...record, brand_id: brandId, assigned_to: userId, created_by: userId }).select("id").single();
        if (error) result.errors.push(`${name} : ${error.message}`);
        else { result.created++; contacts.push({ ...record, id: String(data.id) }); }
        continue;
      }
      const changes = contactChanges(lead, existing, source.canal);
      if (!changes) { result.unchanged++; continue; }
      const { error } = await service.from("contacts").update(changes).eq("id", existing.id).eq("brand_id", brandId);
      if (error) result.errors.push(`${name} : ${error.message}`);
      else { result.updated++; Object.assign(existing, changes); }
    }
  }

  if (!result.folders.length) throw fail400(`Dossier « ${SOURCES[0].label} » introuvable dans cette boîte mail.`);
  return result;
}

async function signatureOf(secret: string, email: string) {
  try {
    const result = await gmailApi<{ sendAs?: { sendAsEmail: string; isPrimary?: boolean; signature?: string }[] }>(secret, "settings/sendAs");
    const list = result.sendAs ?? [];
    return (list.find(s => s.sendAsEmail.toLowerCase() === email.toLowerCase()) ?? list.find(s => s.isPrimary))?.signature ?? "";
  } catch { return ""; }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders });
  if (req.method !== "POST") return respond({ error: "Methode non autorisee." }, 405);

  try {
    const service = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
    const internal = internalCaller(req); // API des agents : import inbound uniquement
    let userId = internal?.userId ?? "";
    let brandId = internal?.brandId ?? "";
    if (!internal) {
      const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
      const { data: { user }, error: authError } = await service.auth.getUser(token);
      if (authError || !user) return respond({ error: "Session invalide." }, 401);
      userId = user.id;

      const { data: profile } = await service.from("profiles").select("active, role, active_brand_id").eq("id", user.id).maybeSingle();
      if (!profile?.active || !["admin", "editor"].includes(String(profile.role))) return respond({ error: "Accès réservé aux administrateurs et éditeurs." }, 403);
      const { data: memberships } = await service.from("profile_brands").select("brand_id").eq("profile_id", user.id);
      const brandIds = (memberships || []).map(m => String(m.brand_id));
      brandId = brandIds.includes(String(profile.active_brand_id)) ? String(profile.active_brand_id) : brandIds[0];
    }

    const body = await req.json() as Record<string, unknown>;
    const action = String(body.action || "");
    if (internal && action !== "inbound_sync") return respond({ error: "Action non autorisée aux agents." }, 403);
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
    const secret = account.secret;

    try {
      switch (action) {
        case "status": {
          const info = await gmailApi<{ emailAddress: string }>(secret, "profile");
          // `api` permet à l'interface de détecter une fonction en ligne trop ancienne.
          return respond({ connected: true, email: info.emailAddress, name: account.from_name, api: 2 });
        }

        case "labels": {
          const visible = (await listLabels(secret)).filter(l => l.type === "user" || SYSTEM_LABELS.includes(l.id));
          const detailed = await pooled(visible, l => gmailApi<GmailLabel>(secret, `labels/${l.id}`), 10);
          return respond({ labels: detailed.map(l => ({ id: l.id, name: l.name, type: l.type, unread: l.threadsUnread ?? 0, total: l.threadsTotal ?? 0, color: l.color?.backgroundColor })) });
        }

        case "list": {
          // `folder` : ancienne interface, encore en ligne tant que le site n'est pas republié.
          const legacy = body.folder === "sent" ? "SENT" : body.folder === "inbox" ? "INBOX" : "";
          const labelId = isId(body.labelId) ? body.labelId : legacy;
          const q = String(body.q || "").slice(0, 600);
          const list = await gmailApi<{ threads?: { id: string; historyId?: string }[]; nextPageToken?: string }>(secret, "threads", {
            maxResults: "30",
            ...(labelId ? { labelIds: [labelId] } : {}),
            ...(labelId === "SPAM" || labelId === "TRASH" ? { includeSpamTrash: "true" } : {}),
            ...(q ? { q } : {}),
            ...(body.pageToken ? { pageToken: String(body.pageToken) } : {}),
          });
          // `known` : conversations que l'interface a déjà ; inchangées, elles ne sont pas relues (quota Gmail).
          const known = (body.known && typeof body.known === "object" ? body.known : {}) as Record<string, unknown>;
          const threads = await pooled(list.threads ?? [], async t => {
            if (t.historyId && known[t.id] === t.historyId) return { id: t.id, cached: true, date: null };
            const thread = await gmailApi<GmailThread>(secret, `threads/${t.id}`, { format: "metadata", metadataHeaders: ["From", "To", "Subject", "Content-Type"] });
            return { ...summary(thread), historyId: t.historyId };
          }, 5);
          if (!body.known) threads.sort((a, b) => String(b.date).localeCompare(String(a.date)));
          return respond({ threads, nextPageToken: list.nextPageToken ?? null });
        }

        case "thread": {
          if (!isId(body.id)) throw fail400("Identifiant invalide.");
          const thread = await gmailApi<GmailThread>(secret, `threads/${body.id}`, { format: "full" });
          const messages = await pooled(thread.messages ?? [], m => fullMessage(secret, m), 4);
          return respond({ id: thread.id, messages, labelIds: [...new Set((thread.messages ?? []).flatMap(m => m.labelIds ?? []))] });
        }

        case "attachment": {
          if (!isId(body.messageId) || !/^[A-Za-z0-9_-]+$/.test(String(body.attachmentId))) throw fail400("Identifiant invalide.");
          return respond({ data: base64(await attachmentData(secret, body.messageId, String(body.attachmentId))) });
        }

        // Déplacer, archiver, lu / non lu, suivre, spam : tout passe par les libellés Gmail.
        case "modify": {
          const ids = idList(body.ids);
          const addLabelIds = idList(body.add);
          const removeLabelIds = idList(body.remove);
          if (!ids.length || (!addLabelIds.length && !removeLabelIds.length)) throw fail400("Rien à modifier.");
          await pooled(ids, id => gmailApi(secret, `threads/${id}/modify`, {}, { method: "POST", body: { addLabelIds, removeLabelIds } }));
          return respond({ success: true });
        }

        // Corbeille uniquement : aucune suppression définitive depuis le CRM.
        case "trash":
        case "untrash": {
          const ids = idList(body.ids);
          if (!ids.length) throw fail400("Rien à modifier.");
          await pooled(ids, id => gmailApi(secret, `threads/${id}/${action}`, {}, { method: "POST" }));
          return respond({ success: true });
        }

        case "label_create": {
          const label = await gmailApi<GmailLabel>(secret, "labels", {}, { method: "POST", body: { name: labelName(body.name), labelListVisibility: "labelShow", messageListVisibility: "show" } });
          return respond({ id: label.id, name: label.name });
        }

        case "label_rename": {
          if (!isId(body.id)) throw fail400("Identifiant invalide.");
          const name = labelName(body.name);
          const labels = await listLabels(secret);
          const current = labels.find(l => l.id === body.id && l.type === "user");
          if (!current) throw fail400("Dossier introuvable.");
          await gmailApi(secret, `labels/${current.id}`, {}, { method: "PATCH", body: { name } });
          // Les sous-dossiers suivent leur parent.
          for (const child of labels.filter(l => l.type === "user" && l.name.startsWith(`${current.name}/`))) {
            await gmailApi(secret, `labels/${child.id}`, {}, { method: "PATCH", body: { name: name + child.name.slice(current.name.length) } });
          }
          return respond({ success: true });
        }

        // Supprime le dossier et ses sous-dossiers ; les mails restent dans la boîte.
        case "label_delete": {
          if (!isId(body.id)) throw fail400("Identifiant invalide.");
          const labels = await listLabels(secret);
          const current = labels.find(l => l.id === body.id && l.type === "user");
          if (!current) throw fail400("Dossier introuvable.");
          for (const label of labels.filter(l => l.type === "user" && (l.id === current.id || l.name.startsWith(`${current.name}/`)))) {
            await gmailApi(secret, `labels/${label.id}`, {}, { method: "DELETE" });
          }
          return respond({ success: true });
        }

        case "inbound_sync":
          return respond(await syncInbound(service, secret, account.from_email, brandId, userId));

        case "signature":
          return respond({ signature: htmlToText(await signatureOf(secret, account.from_email)) });

        // Assistant IA : rien n'est envoyé, les textes sont seulement proposés à la relecture.
        case "ai_suggest": {
          if (!isId(body.id)) throw fail400("Identifiant invalide.");
          const settings = await aiSettings(service, brandId, userId);
          const { subject, messages } = await extractThread(secret, body.id);
          return respond({ ...await suggestReplies(settings, { name: account.from_name, email: account.from_email }, subject, messages), model: settings.model });
        }

        case "ai_rewrite": {
          const draft = String(body.text || "").trim();
          if (!draft || draft.length > 20_000) throw fail400("Écrivez d'abord votre message (20 000 caractères maximum).");
          const settings = await aiSettings(service, brandId, userId);
          const context = isId(body.id) ? await extractThread(secret, body.id) : { subject: "", messages: [] };
          return respond({ text: await rewriteDraft(settings, draft, context.subject, context.messages), model: settings.model });
        }

        case "send": {
          const to = String(body.to || "").trim();
          const cc = String(body.cc || "").trim();
          const bcc = String(body.bcc || "").trim();
          const subject = String(body.subject || "").trim();
          const text = String(body.text || "").trim();
          if (!to || !subject || !text) throw fail400("Destinataire, objet et message sont obligatoires.");

          let recipients: string[];
          try { recipients = [to, cc, bcc].flatMap(parseAddressList).map(a => a.email.toLowerCase()); }
          catch (e) { throw fail400((e as Error).message); }
          if (recipients.length > 30) throw fail400("30 destinataires maximum par message.");
          const contacts: { id: string }[] = [];
          for (const email of recipients) {
            const pattern = email.replace(/[\\%_]/g, "\\$&");
            const { data: rows } = await service.from("contacts").select("id, email_opted_out_at").eq("brand_id", brandId).ilike("email", pattern);
            if (rows?.some(r => r.email_opted_out_at)) return respond({ error: `${email} s'est désinscrit des emails de cet espace.` }, 409);
            if (rows?.[0]) contacts.push(rows[0]);
          }

          const attachments = (Array.isArray(body.attachments) ? body.attachments : []).map((a: Record<string, unknown>) => ({ filename: String(a.filename || ""), contentType: String(a.contentType || ""), contentBase64: String(a.contentBase64 || "") }));
          // Transfert : les pièces jointes d'origine sont reprises depuis Gmail.
          for (const file of (Array.isArray(body.forward) ? body.forward : []) as Record<string, unknown>[]) {
            if (!isId(file.messageId) || !/^[A-Za-z0-9_-]+$/.test(String(file.attachmentId))) throw fail400("Pièce jointe invalide.");
            attachments.push({ filename: String(file.filename || ""), contentType: String(file.contentType || ""), contentBase64: base64(await attachmentData(secret, file.messageId, String(file.attachmentId))) });
          }
          if (attachments.reduce((total, a) => total + a.contentBase64.length, 0) > 28 * 1024 * 1024) throw fail400("Pièces jointes trop lourdes (20 Mo maximum).");

          const signature = body.signature ? await signatureOf(secret, account.from_email) : "";
          const quotedHtml = String(body.quotedHtml || "");
          const html = `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.5">${esc(text).replace(/\n/g, "<br>")}</div>`
            + (signature ? `<br><div>${signature}</div>` : "")
            + (quotedHtml ? `<br><blockquote style="margin:0 0 0 8px;padding-left:12px;border-left:2px solid #ddd;color:#555">${quotedHtml}</blockquote>` : "");

          const sent = await sendEmailViaGmail({
            to, cc, bcc, subject, html, attachments, fromName: account.from_name, fromEmail: account.from_email, credentialPrefix: secret,
            threadId: isId(body.threadId) ? body.threadId : undefined,
            inReplyTo: body.inReplyTo ? String(body.inReplyTo) : undefined,
            references: body.references ? String(body.references) : undefined,
          });

          const now = new Date().toISOString();
          for (const contact of contacts) {
            await service.from("interactions").insert({ contact_id: contact.id, user_id: userId, type: "Email", date_heure: now, duree: 0, resultat: "Envoyé", notes: `[${body.inReplyTo ? "Réponse" : "Email"} manuel] ${subject} - GMAIL #${sent.id}`, brand_id: brandId });
            await service.from("contacts").update({ derniere_interaction: now }).eq("id", contact.id);
          }
          return respond({ success: true, id: sent.id, threadId: sent.threadId, recorded: contacts.length > 0 });
        }

        default:
          return respond({ error: "Action inconnue." }, 400);
      }
    } catch (error) {
      const e = error as Error & { status?: number };
      const message = e.message || "Erreur inconnue";
      if (e.status === 429 || isGmailQuota(message)) return respond({ error: message, code: "quota" }, 429);
      const code = /non configuré/.test(message) ? "not_configured"
        : /insufficient|scope|Autorisation Gmail/i.test(message) ? "missing_scope"
        : "error";
      return respond({ error: message, code }, code !== "error" || (e.status && e.status < 500) ? 400 : 500);
    }
  } catch (err) {
    return respond({ error: (err as Error).message }, 500);
  }
});
