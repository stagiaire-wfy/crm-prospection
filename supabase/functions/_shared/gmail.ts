type GmailSendInput = {
  to: string;
  subject: string;
  html: string;
  text?: string;
  fromName?: string;
  fromEmail?: string;
  credentialPrefix?: string;
  threadId?: string;       // répondre dans un fil existant
  inReplyTo?: string;      // en-tête Message-ID du message auquel on répond
  references?: string;
  cc?: string;
  bcc?: string;
  attachment?: GmailAttachment;
  attachments?: GmailAttachment[];
};

type GmailAttachment = {
  filename: string;
  contentType: string;
  contentBase64: string;
};

type GmailSendResult = {
  id: string;
  threadId?: string;
};

const requiredSecret = (name: string) => {
  const value = Deno.env.get(name)?.trim();
  if (!value) throw new Error(`${name} non configuré dans les secrets Supabase.`);
  return value;
};

const stripHeaderBreaks = (value: string) => value.replace(/[\r\n]+/g, " ").trim();

const utf8Base64 = (value: string) => {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
};

const base64Url = (value: string) => utf8Base64(value)
  .replace(/\+/g, "-")
  .replace(/\//g, "_")
  .replace(/=+$/g, "");

const wrapBase64 = (value: string) => value.match(/.{1,76}/g)?.join("\r\n") || "";

export const htmlToText = (html: string) => html
  .replace(/<style[\s\S]*?<\/style>/gi, " ")
  .replace(/<script[\s\S]*?<\/script>/gi, " ")
  .replace(/<br\s*\/?>/gi, "\n")
  .replace(/<\/p>/gi, "\n\n")
  .replace(/<[^>]+>/g, " ")
  .replace(/&nbsp;/gi, " ")
  .replace(/&amp;/gi, "&")
  .replace(/&lt;/gi, "<")
  .replace(/&gt;/gi, ">")
  .replace(/[ \t]+/g, " ")
  .replace(/\n{3,}/g, "\n\n")
  .trim();

const gmailSecretName = (prefix: string, suffix: string) => `${prefix.replace(/[^A-Z0-9_]/gi, '').toUpperCase()}_${suffix}`;

// Jeton d'accès réutilisé tant qu'il reste valide (une liste de mails fait des dizaines d'appels).
const tokenCache = new Map<string, { value: Promise<string>; expires: number }>();

function gmailAccessToken(credentialPrefix = 'GMAIL') {
  const cached = tokenCache.get(credentialPrefix);
  if (cached && cached.expires > Date.now()) return cached.value;
  const value = requestAccessToken(credentialPrefix);
  tokenCache.set(credentialPrefix, { value, expires: Date.now() + 45 * 60_000 });
  value.catch(() => tokenCache.delete(credentialPrefix));
  return value;
}

async function requestAccessToken(credentialPrefix: string) {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: requiredSecret(gmailSecretName(credentialPrefix, "CLIENT_ID")),
      client_secret: requiredSecret(gmailSecretName(credentialPrefix, "CLIENT_SECRET")),
      refresh_token: requiredSecret(gmailSecretName(credentialPrefix, "REFRESH_TOKEN")),
      grant_type: "refresh_token",
    }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok || typeof payload.access_token !== "string") {
    const reason = payload.error_description || payload.error || `HTTP ${response.status}`;
    throw new Error(`Autorisation Gmail impossible : ${reason}`);
  }
  return payload.access_token as string;
}

const isAscii = (value: string) => /^[\x20-\x7e]*$/.test(value);
const encodeWord = (value: string) => isAscii(value) ? value : `=?UTF-8?B?${utf8Base64(value)}?=`;

// « Nom <a@b.fr>, c@d.fr » → liste d'adresses validées (les virgules entre guillemets sont conservées).
export function parseAddressList(value: string): { name: string; email: string }[] {
  const items = stripHeaderBreaks(value || "").match(/(?:"[^"]*"|<[^>]*>|[^,;"<]+)+/g) ?? [];
  return items.map(item => item.trim()).filter(Boolean).map(item => {
    const match = item.match(/^(.*)<([^>]*)>$/);
    const email = (match ? match[2] : item).trim();
    const name = match ? match[1].replace(/"/g, "").trim() : "";
    if (!/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(email)) throw new Error(`Adresse e-mail invalide : ${email}`);
    return { name, email };
  });
}

const formatAddresses = (value: string) => parseAddressList(value)
  .map(({ name, email }) => !name ? email : isAscii(name) ? `"${name}" <${email}>` : `${encodeWord(name)} <${email}>`)
  .join(", ");

export function mimeMessage(input: GmailSendInput) {
  const credentialPrefix = input.credentialPrefix || 'GMAIL';
  const fromEmail = input.fromEmail?.trim() || requiredSecret(gmailSecretName(credentialPrefix, "FROM_EMAIL"));
  const fromName = stripHeaderBreaks(input.fromName || 'WebFitYou');
  const to = formatAddresses(input.to);
  const cc = formatAddresses(input.cc || "");
  const bcc = formatAddresses(input.bcc || "");
  const subject = stripHeaderBreaks(input.subject);
  if (!to) throw new Error("Adresse e-mail destinataire invalide.");
  if (!subject) throw new Error("Objet de l'e-mail manquant.");

  const alternativeBoundary = `wfy_alt_${crypto.randomUUID().replaceAll("-", "")}`;
  const text = input.text?.trim() || htmlToText(input.html);
  const alternativeParts = [
    `--${alternativeBoundary}`,
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    wrapBase64(utf8Base64(text)),
    `--${alternativeBoundary}`,
    "Content-Type: text/html; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    wrapBase64(utf8Base64(input.html)),
    `--${alternativeBoundary}--`,
  ];

  const headers = [
    `From: ${encodeWord(fromName)} <${stripHeaderBreaks(fromEmail)}>`,
    `To: ${to}`,
    ...(cc ? [`Cc: ${cc}`] : []),
    ...(bcc ? [`Bcc: ${bcc}`] : []),
    `Subject: =?UTF-8?B?${utf8Base64(subject)}?=`,
    "MIME-Version: 1.0",
  ];
  if (input.inReplyTo) headers.push(`In-Reply-To: ${stripHeaderBreaks(input.inReplyTo)}`);
  if (input.references || input.inReplyTo) headers.push(`References: ${stripHeaderBreaks(input.references || input.inReplyTo || '')}`);

  const attachments = [...(input.attachment ? [input.attachment] : []), ...(input.attachments ?? [])];
  if (attachments.length === 0) {
    return [
      ...headers,
      `Content-Type: multipart/alternative; boundary="${alternativeBoundary}"`,
      "",
      ...alternativeParts,
      "",
    ].join("\r\n");
  }

  const mixedBoundary = `wfy_mixed_${crypto.randomUUID().replaceAll("-", "")}`;
  const attachmentParts = attachments.flatMap(attachment => {
    const filename = stripHeaderBreaks(attachment.filename) || "piece-jointe";
    const contentType = stripHeaderBreaks(attachment.contentType) || "application/octet-stream";
    const encodedFilename = `=?UTF-8?B?${utf8Base64(filename)}?=`;
    return [
      `--${mixedBoundary}`,
      `Content-Type: ${contentType}; name="${encodedFilename}"`,
      "Content-Transfer-Encoding: base64",
      `Content-Disposition: attachment; filename="${encodedFilename}"`,
      "",
      wrapBase64(attachment.contentBase64),
    ];
  });

  return [
    ...headers,
    `Content-Type: multipart/mixed; boundary="${mixedBoundary}"`,
    "",
    `--${mixedBoundary}`,
    `Content-Type: multipart/alternative; boundary="${alternativeBoundary}"`,
    "",
    ...alternativeParts,
    ...attachmentParts,
    `--${mixedBoundary}--`,
    "",
  ].join("\r\n");
}

export async function sendEmailViaGmail(input: GmailSendInput): Promise<GmailSendResult> {
  const accessToken = await gmailAccessToken(input.credentialPrefix);
  const response = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ raw: base64Url(mimeMessage(input)), ...(input.threadId ? { threadId: input.threadId } : {}) }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok || typeof payload.id !== "string") {
    const reason = payload.error?.message || payload.error || `HTTP ${response.status}`;
    throw new Error(`Envoi Gmail impossible : ${reason}`);
  }
  return { id: payload.id, threadId: payload.threadId };
}

// Appel générique à l'API Gmail avec les identifiants du préfixe donné.
// Gmail limite le nombre d'appels par minute et par boîte.
export const isGmailQuota = (message: string) => /quota exceeded|rate limit|too many requests/i.test(message);

export async function gmailApi<T = Record<string, unknown>>(
  credentialPrefix: string,
  path: string,
  query: Record<string, string | string[]> = {},
  init: { method?: "GET" | "POST" | "PATCH" | "DELETE"; body?: unknown } = {},
): Promise<T> {
  const accessToken = await gmailAccessToken(credentialPrefix);
  const url = new URL(`https://gmail.googleapis.com/gmail/v1/users/me/${path}`);
  for (const [key, value] of Object.entries(query)) {
    for (const item of Array.isArray(value) ? value : [value]) url.searchParams.append(key, item);
  }
  const method = init.method || "GET";
  // Les lectures sont retentées avec un délai croissant ; jamais les modifications.
  const delays = method === "GET" ? [1500, 4000, 9000] : [];
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(url, {
      method,
      headers: { Authorization: `Bearer ${accessToken}`, ...(init.body ? { "Content-Type": "application/json" } : {}) },
      ...(init.body ? { body: JSON.stringify(init.body) } : {}),
    });
    const payload = await response.json().catch(() => ({}));
    if (response.ok) return payload as T;

    const reason = String(payload.error?.message || payload.error || `HTTP ${response.status}`);
    const quota = response.status === 429 || isGmailQuota(reason);
    if (quota && attempt < delays.length) {
      await new Promise(resolve => setTimeout(resolve, delays[attempt] + Math.random() * 1000));
      continue;
    }
    const error = new Error(quota
      ? "Gmail limite le nombre de lectures par minute (quota atteint). Patientez une minute, puis réessayez."
      : `${method === "GET" ? "Lecture" : "Action"} Gmail impossible : ${reason}`) as Error & { status?: number };
    error.status = quota ? 429 : response.status;
    throw error;
  }
}
