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
  attachment?: {
    filename: string;
    contentType: string;
    contentBase64: string;
  };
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

async function gmailAccessToken(credentialPrefix = 'GMAIL') {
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

function mimeMessage(input: GmailSendInput) {
  const credentialPrefix = input.credentialPrefix || 'GMAIL';
  const fromEmail = input.fromEmail?.trim() || requiredSecret(gmailSecretName(credentialPrefix, "FROM_EMAIL"));
  const fromName = stripHeaderBreaks(input.fromName || 'WebFitYou');
  const to = stripHeaderBreaks(input.to);
  const subject = stripHeaderBreaks(input.subject);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
    throw new Error("Adresse e-mail destinataire invalide.");
  }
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
    `From: ${fromName} <${stripHeaderBreaks(fromEmail)}>`,
    `To: ${to}`,
    `Subject: =?UTF-8?B?${utf8Base64(subject)}?=`,
    "MIME-Version: 1.0",
  ];
  if (input.inReplyTo) headers.push(`In-Reply-To: ${stripHeaderBreaks(input.inReplyTo)}`);
  if (input.references || input.inReplyTo) headers.push(`References: ${stripHeaderBreaks(input.references || input.inReplyTo || '')}`);

  if (!input.attachment) {
    return [
      ...headers,
      `Content-Type: multipart/alternative; boundary="${alternativeBoundary}"`,
      "",
      ...alternativeParts,
      "",
    ].join("\r\n");
  }

  const filename = stripHeaderBreaks(input.attachment.filename) || "piece-jointe";
  const contentType = stripHeaderBreaks(input.attachment.contentType) || "application/octet-stream";
  const encodedFilename = `=?UTF-8?B?${utf8Base64(filename)}?=`;
  const mixedBoundary = `wfy_mixed_${crypto.randomUUID().replaceAll("-", "")}`;

  return [
    ...headers,
    `Content-Type: multipart/mixed; boundary="${mixedBoundary}"`,
    "",
    `--${mixedBoundary}`,
    `Content-Type: multipart/alternative; boundary="${alternativeBoundary}"`,
    "",
    ...alternativeParts,
    `--${mixedBoundary}`,
    `Content-Type: ${contentType}; name="${encodedFilename}"`,
    "Content-Transfer-Encoding: base64",
    `Content-Disposition: attachment; filename="${encodedFilename}"`,
    "",
    wrapBase64(input.attachment.contentBase64),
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

// Appel générique à l'API Gmail avec les identifiants du préfixe donné (lecture de la boîte).
export async function gmailApi<T = Record<string, unknown>>(credentialPrefix: string, path: string, query: Record<string, string | string[]> = {}): Promise<T> {
  const accessToken = await gmailAccessToken(credentialPrefix);
  const url = new URL(`https://gmail.googleapis.com/gmail/v1/users/me/${path}`);
  for (const [key, value] of Object.entries(query)) {
    for (const item of Array.isArray(value) ? value : [value]) url.searchParams.append(key, item);
  }
  const response = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const reason = payload.error?.message || payload.error || `HTTP ${response.status}`;
    const error = new Error(`Lecture Gmail impossible : ${reason}`) as Error & { status?: number };
    error.status = response.status;
    throw error;
  }
  return payload as T;
}
