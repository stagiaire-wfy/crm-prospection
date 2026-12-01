// Prospects entrants : lecture des notifications de formulaire du site rangées dans un dossier Gmail.
// Fonctions pures (aucun accès réseau), pour pouvoir être vérifiées isolément.

// Un dossier Gmail = un canal d'acquisition. Pour suivre un nouveau dossier, ajouter une ligne ici.
export const SOURCES = [
  { label: "5- Prospect/3) Chat GPT Ads", match: /(^|\/)[^/]*prospect[^/]*\/[^/]*chat\s*gpt\s*ads$/i, canal: "ChatGPT Ads" },
];

export type Mail = { ref: string; subject: string; from: string; date: string; html: string; text: string };
export type Request = { ref: string; type: string; date: string; need: string; message: string; site: string; budget: string };
export type Lead = {
  prenom: string; nom: string; email: string; telephone: string; entreprise: string; site_web: string; secteur_activite: string;
  requests: Request[];
};
export type Existing = {
  id: string; email: string | null; telephone: string | null; entreprise: string | null; site_web: string | null; secteur_activite: string | null;
  origine: string | null; canal: string | null; tags: string[] | null; notes_entreprise: string | null;
};

const KINDS: [RegExp, string][] = [
  [/^nouvel audit rapide/i, "Audit rapide"],
  [/^nouvel audit gratuit/i, "Audit gratuit"],
  [/^nouvelle demande de devis/i, "Demande de devis"],
  [/^nouveau (prospect|lead)/i, "Formulaire projet"],
];
export const TYPES = KINDS.map(k => k[1]);

const plain = (value: string) => value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s*:\s*$/, "").replace(/\s+/g, " ").trim();

const LABELS = new Set([
  "e-mail", "email", "email de contact", "telephone", "site web", "entreprise", "source", "contact principal", "secteur d'activite",
  "budget mensuel", "objectifs prioritaires", "date de soumission", "date de demande", "service demande", "description du projet",
  "besoin declare", "objectif ou note",
]);

const decodeEntities = (value: string) => value.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (all, code: string) => {
  if (code[0] === "#") {
    const point = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : Number(code.slice(1));
    return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : "";
  }
  const named: Record<string, string> = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", rsquo: "’", zwnj: "", eacute: "é", egrave: "è" };
  return named[code.toLowerCase()] ?? all;
});

// Une ligne par bloc : chaque libellé du formulaire se retrouve juste avant sa valeur.
export const toLines = (html: string, text = "") => (html
  ? decodeEntities(html
    .replace(/<(head|style|script)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/\r?\n/g, " ")
    .replace(/<\/?(td|th|tr|p|div|h[1-6]|li|ul|table|br)\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " "))
  : text).split("\n").map(line => line.replace(/‌/g, "").replace(/\s+/g, " ").trim()).filter(Boolean);

const field = (lines: string[], ...labels: string[]) => {
  for (const label of labels) {
    const index = lines.findIndex(line => plain(line) === label);
    const value = index >= 0 ? lines[index + 1] ?? "" : "";
    if (value && !LABELS.has(plain(value))) return value;
  }
  return "";
};

const emailIn = (value: string) => value.match(/[^\s<>(),;:"]+@[^\s<>(),;:"]+\.[a-z]{2,}/i)?.[0].toLowerCase() ?? "";
const phone = (value: string) => value.replace(/\D/g, "").length >= 8 ? value.replace(/[^\d+ .()-]/g, "").trim() : "";
export const phoneKey = (value: string | null) => { const digits = String(value ?? "").replace(/\D/g, ""); return digits.length >= 8 ? digits.slice(-9) : ""; };
const website = (value: string) => /^(https?:\/\/)?[^\s@/]+\.[a-z]{2,}(\/\S*)?$/i.test(value) ? value : "";
const filled = (value: string) => /^(non[_ ]precise|aucun)/i.test(plain(value)) ? "" : value;

export const splitName = (raw: string) => {
  let words = raw.replace(/\b(monsieur|madame|mademoiselle|mr|mme)\b\.?/gi, " ").replace(/[.\s]+$/, "").split(/\s+/).filter(Boolean);
  // « Bennouna Bennouna » : prénom et nom saisis à l'identique.
  const half = words.length / 2;
  if (words.length % 2 === 0 && words.slice(0, half).join(" ").toLowerCase() === words.slice(half).join(" ").toLowerCase()) words = words.slice(0, half);
  words = words.map(w => w === w.toLowerCase() ? w.replace(/(^|-)(\p{L})/gu, (_, dash, letter) => dash + letter.toUpperCase()) : w);
  return words.length > 1 ? { prenom: words[0], nom: words.slice(1).join(" ") } : { prenom: "", nom: words[0] ?? "" };
};

// Renvoie null si le mail n'est pas exploitable (réponse, mail interne sans formulaire…).
export function parseLead(mail: Mail, ownDomain: string): Lead | null {
  const own = (email: string) => email.endsWith(`@${ownDomain.toLowerCase()}`);
  const sender = emailIn(mail.from);
  const subject = mail.subject.trim();
  const type = KINDS.find(([pattern]) => pattern.test(subject))?.[1];
  const lines = toLines(mail.html, mail.text);

  if (!type) {
    // Mail écrit directement par un prospect et rangé à la main dans le dossier.
    if (!sender || own(sender) || /^(no-?reply|mailer-daemon|postmaster|notifications?)@/.test(sender)) return null;
    const name = mail.from.replace(/<.*>/, "").replace(/"/g, "").trim();
    return {
      ...splitName(name.includes("@") ? "" : name), email: sender, telephone: "", entreprise: "", site_web: "", secteur_activite: "",
      requests: [{ ref: mail.ref, type: "Email direct", date: mail.date, need: subject, message: "", site: "", budget: "" }],
    };
  }

  const email = emailIn(field(lines, "e-mail", "email de contact", "email"));
  const telephone = phone(field(lines, "telephone"));
  if ((!email && !telephone) || (email && own(email))) return null;

  const fromSubject = subject.replace(/^[^—–:-]*(?:audit [a-zé]+|prospect|lead|devis)\s*[—–:-]\s*/i, "").split("·")[0].trim();
  const name = splitName(field(lines, "contact principal") || fromSubject);
  const analysed = lines.map(l => l.match(/^Site analys[ée]\s*:\s*(\S+)/i)?.[1]).find(Boolean) ?? "";
  const site = website(field(lines, "site web")) || website(analysed);
  const highlight = field(lines, "besoin declare", "objectifs prioritaires", "service demande");
  // Sous le besoin déclaré, le formulaire projet répète parfois une précision.
  const detail = (() => {
    const index = lines.findIndex(line => plain(line) === "besoin declare");
    const next = index >= 0 ? lines[index + 2] ?? "" : "";
    return next && !LABELS.has(plain(next)) ? next : "";
  })();

  return {
    ...name, email, telephone, entreprise: field(lines, "entreprise"), site_web: site, secteur_activite: filled(field(lines, "secteur d'activite")),
    requests: [{
      ref: mail.ref, type, date: mail.date, need: [highlight, detail].filter(Boolean).join(" — "),
      message: field(lines, "objectif ou note", "description du projet"), site, budget: filled(field(lines, "budget mensuel")),
    }],
  };
}

// Plusieurs envois d'une même personne (même email ou même téléphone) ne font qu'un prospect.
export function mergeLeads(leads: Lead[]): Lead[] {
  const people: Lead[] = [];
  for (const lead of [...leads].sort((a, b) => a.requests[0].date.localeCompare(b.requests[0].date))) {
    const same = people.find(p => (lead.email && p.email === lead.email) || (phoneKey(lead.telephone) && phoneKey(p.telephone) === phoneKey(lead.telephone)));
    if (!same) { people.push({ ...lead, requests: [...lead.requests] }); continue; }
    for (const key of ["prenom", "nom", "email", "telephone", "entreprise", "site_web", "secteur_activite"] as const) {
      if (!same[key]) same[key] = lead[key];
    }
    same.requests.push(...lead.requests);
  }
  return people;
}

const noteDate = (iso: string) => new Date(iso).toLocaleString("fr-FR", { timeZone: "Europe/Paris", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
const title = (request: Request, canal: string) => `[Inbound ${canal}] ${request.type} du ${noteDate(request.date)}`;
// La référence du mail évite de le relire à la synchronisation suivante.
const heading = (request: Request, canal: string) => `${title(request, canal)} (réf. ${request.ref})`;
const note = (request: Request, canal: string) => [
  heading(request, canal),
  request.need && `Besoin : ${request.need}`,
  request.message && `Message : ${request.message}`,
  request.budget && `Budget : ${request.budget}`,
  request.site && `Site : ${request.site}`,
].filter(Boolean).join("\n");

const tagsFor = (lead: Lead, canal: string, current: string[] = []) => [...new Set([...current, canal, ...lead.requests.map(r => r.type)])];

export const newContact = (lead: Lead, canal: string) => ({
  prenom: lead.prenom, nom: lead.nom, email: lead.email, telephone: lead.telephone, entreprise: lead.entreprise,
  site_web: lead.site_web, secteur_activite: lead.secteur_activite, statut: "Nouveau", pays: "France",
  origine: "inbound", canal, tags: tagsFor(lead, canal), notes_entreprise: lead.requests.map(r => note(r, canal)).join("\n\n"),
  created_at: lead.requests[0].date,
});

// Fiche déjà présente : on complète les champs vides sans jamais écraser la saisie existante.
export function contactChanges(lead: Lead, existing: Existing, canal: string): Record<string, unknown> | null {
  const changes: Record<string, unknown> = {};
  for (const key of ["email", "telephone", "entreprise", "site_web", "secteur_activite"] as const) {
    if (!existing[key] && lead[key]) changes[key] = lead[key];
  }
  if (existing.origine !== "inbound") changes.origine = "inbound";
  if (!existing.canal) changes.canal = canal;
  const tags = tagsFor(lead, canal, existing.tags ?? []);
  if (tags.length !== (existing.tags ?? []).length) changes.tags = tags;
  let notes = existing.notes_entreprise ?? "";
  for (const request of lead.requests) {
    if (notes.includes(`(réf. ${request.ref})`)) continue;
    notes = [notes, note(request, canal)].filter(Boolean).join("\n\n");
  }
  if (notes !== (existing.notes_entreprise ?? "")) changes.notes_entreprise = notes;
  return Object.keys(changes).length ? changes : null;
}

export const findExisting = (lead: Lead, contacts: Existing[]) =>
  (lead.email ? contacts.find(c => c.email?.trim().toLowerCase() === lead.email) : undefined)
  ?? (phoneKey(lead.telephone) ? contacts.find(c => phoneKey(c.telephone) === phoneKey(lead.telephone) && (!c.email || !lead.email)) : undefined);
