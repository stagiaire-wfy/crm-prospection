#!/usr/bin/env node
import { randomUUID } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const apiUrl = (process.env.CRM_API_URL || "").replace(/\/$/, "");
const apiKey = process.env.CRM_API_KEY || "";
const brandName = process.env.CRM_BRAND_NAME || "l'espace lie a cette cle";

if (!apiUrl || !apiKey) {
  console.error("CRM_API_URL et CRM_API_KEY sont obligatoires.");
  process.exit(1);
}

type Json = Record<string, unknown>;

async function callApi(method: string, path: string, body?: Json, query?: Record<string, string | number | undefined>) {
  const url = new URL(`${apiUrl}/${path.replace(/^\//, "")}`);
  for (const [key, value] of Object.entries(query || {})) {
    if (value !== undefined && value !== "") url.searchParams.set(key, String(value));
  }
  const requestId = randomUUID();
  const response = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "X-Request-Id": requestId,
      ...(method === "GET" ? {} : { "Idempotency-Key": requestId }),
    },
    body: method === "GET" ? undefined : JSON.stringify(body || {}),
  });
  const payload = await response.json().catch(() => ({ error: `Réponse HTTP ${response.status} non JSON` }));
  if (!response.ok) {
    const message = typeof payload?.error === "string" ? payload.error : `Erreur CRM HTTP ${response.status}`;
    throw new Error(message);
  }
  return payload;
}

function toolResult(payload: unknown) {
  const text = JSON.stringify(payload, null, 2);
  return { content: [{ type: "text" as const, text }] };
}

function errorResult(error: unknown) {
  return {
    isError: true,
    content: [{ type: "text" as const, text: error instanceof Error ? error.message : "Erreur CRM inconnue" }],
  };
}

async function execute(operation: () => Promise<unknown>) {
  try { return toolResult(await operation()); }
  catch (error) { return errorResult(error); }
}

const userId = z.string().uuid().describe("Identifiant UUID du commercial concerné");
const contactId = z.string().uuid().describe("Identifiant UUID du contact");
const dateTime = z.string().datetime({ offset: true }).describe("Date ISO 8601 avec fuseau horaire");

const server = new McpServer(
  { name: `crm-${brandName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`, version: "1.4.0" },
  {
    instructions: [
      `Cette connexion est exclusivement reservee a ${brandName}. Ne melange jamais ses prospects, templates, actions ou rapports avec une autre marque.`,
      "La cle API impose aussi cette separation cote serveur.",
      "Utilise ce CRM comme source de vérité pour les prospects et le suivi commercial.",
      "Recherche toujours un contact avant de le créer afin d'éviter les doublons.",
      "Après une conversation commerciale, privilégie crm_record_followup : il enregistre le contact, l'interaction et la prochaine tâche ensemble.",
      "Ne fabrique jamais d'identifiants : utilise crm_search_contacts et crm_list_users.",
      "Dans l'espace Epiderme AI, le pays du contact est obligatoire et doit valoir exactement France ou Israël.",
      "Règle d'identité absolue : France utilise Epiderme AI (avec e final) et contact@epiderme-ai.com ; Israël utilise Epiderm AI (sans e final) et contact@epiderm-ai.com.",
      "Ne choisis jamais un expéditeur d'après la langue, le template ou ton intuition : vérifie et corrige d'abord le champ pays du contact. Le CRM applique ensuite le routage d'email automatiquement.",
      "Demande confirmation à l'utilisateur avant une affectation en masse.",
      "Pour tout le reste du CRM (clients, devis, factures, abonnements, contrats, SEO, contenus, etc.), utilise les outils crm_*_record : crm_list_tables puis crm_describe_table avant d'écrire.",
      "Fichiers Google Sheets, historique SEO / GEO et publicite : crm_list_sheets, crm_list_seo_snapshots, crm_get_seo_report, crm_get_ads_stats (lecture seule).",
      "Les chiffres publicitaires sont arretes a la veille. Les outils crm_sync_* actualisent les donnees : ne les lance que si les chiffres sont anciens ou si l'utilisateur le demande.",
      "Demande confirmation avant toute suppression, et avant d'inscrire des contacts à une séquence ou de lancer une campagne email (envois réels).",
    ].join(" "),
  },
);

server.registerTool("crm_health", {
  title: "Vérifier la connexion CRM",
  description: "Vérifie que l'API CRM et l'identité OpenClaw sont opérationnelles.",
  inputSchema: {},
}, async () => execute(() => callApi("GET", "health")));

server.registerTool("crm_list_users", {
  title: "Lister l'équipe CRM",
  description: "Retourne les utilisateurs avec leurs UUID, rôles et statuts. À appeler avant toute affectation lorsque l'UUID du commercial n'est pas connu.",
  inputSchema: {},
}, async () => execute(() => callApi("GET", "users")));

server.registerTool("crm_search_contacts", {
  title: "Rechercher des prospects",
  description: "Recherche les contacts par nom, société, email, téléphone, site ou réseau social. Toujours utiliser cet outil avant de créer un contact.",
  inputSchema: {
    query: z.string().optional().describe("Texte recherché"),
    assigned_to: z.string().uuid().optional().describe("Filtrer par commercial"),
    status: z.enum(["Nouveau", "En cours", "Converti", "Perdu"]).optional(),
    page: z.number().int().positive().default(1),
    limit: z.number().int().min(1).max(200).default(50),
  },
}, async args => execute(() => callApi("GET", "contacts", undefined, args)));

server.registerTool("crm_get_contact", {
  title: "Consulter un dossier prospect",
  description: "Retourne le contact, son historique d'interactions et ses tâches. Utiliser avant une relance pour comprendre le contexte.",
  inputSchema: { contact_id: contactId },
}, async ({ contact_id }) => execute(() => callApi("GET", `contacts/${contact_id}`)));

server.registerTool("crm_create_contact", {
  title: "Créer un prospect",
  description: "Crée un prospect après vérification d'absence de doublon. Affecter explicitement le commercial si le contexte le permet.",
  inputSchema: {
    prenom: z.string().optional(), nom: z.string().optional(), entreprise: z.string().optional(),
    email: z.string().email().optional(), telephone: z.string().optional(),
    assigned_to: z.string().uuid().optional(),
    statut: z.enum(["Nouveau", "En cours", "Converti", "Perdu"]).default("Nouveau"),
    interet: z.enum(["", "Intéressé", "Non intéressé"]).optional(),
    pays: z.enum(["France", "Israël"]).default("France").describe("Détermine l'identité d'envoi : France = Epiderme AI ; Israël = Epiderm AI"), secteur_activite: z.string().optional(),
    adresse: z.string().optional(), ville: z.string().optional(), code_postal: z.string().optional(),
    notes_entreprise: z.string().optional(), site_web: z.string().url().optional(),
    instagram: z.string().max(500).optional().describe("URL ou identifiant Instagram"),
    facebook: z.string().max(500).optional().describe("URL ou identifiant Facebook"),
    linkedin: z.string().max(500).optional().describe("URL ou identifiant LinkedIn"),
    twitter: z.string().max(500).optional().describe("URL ou identifiant X/Twitter"),
    tags: z.array(z.string()).max(50).optional(),
  },
}, async args => execute(() => callApi("POST", "contacts", args)));

server.registerTool("crm_update_contact", {
  title: "Mettre à jour un prospect",
  description: "Met à jour uniquement les champs fournis. Ne pas effacer une information existante sans demande explicite.",
  inputSchema: {
    contact_id: contactId,
    prenom: z.string().optional(), nom: z.string().optional(), entreprise: z.string().optional(),
    email: z.string().email().optional(), telephone: z.string().optional(),
    statut: z.enum(["Nouveau", "En cours", "Converti", "Perdu"]).optional(),
    interet: z.enum(["", "Intéressé", "Non intéressé"]).optional(),
    assigned_to: z.string().uuid().optional(), pays: z.enum(["France", "Israël"]).optional().describe("France = Epiderme AI ; Israël = Epiderm AI"), secteur_activite: z.string().optional(),
    adresse: z.string().optional(), ville: z.string().optional(), code_postal: z.string().optional(),
    notes_entreprise: z.string().optional(), site_web: z.string().url().optional(),
    instagram: z.string().max(500).optional().describe("URL ou identifiant Instagram"),
    facebook: z.string().max(500).optional().describe("URL ou identifiant Facebook"),
    linkedin: z.string().max(500).optional().describe("URL ou identifiant LinkedIn"),
    twitter: z.string().max(500).optional().describe("URL ou identifiant X/Twitter"),
    tags: z.array(z.string()).max(50).optional(),
  },
}, async ({ contact_id, ...changes }) => execute(() => callApi("PATCH", `contacts/${contact_id}`, changes)));

server.registerTool("crm_log_interaction", {
  title: "Enregistrer une interaction",
  description: "Enregistre un appel, email ou message sur un contact existant. Pour créer simultanément une relance, utiliser plutôt crm_record_followup.",
  inputSchema: {
    contact_id: contactId, user_id: z.string().uuid().optional(),
    type: z.enum(["Appel", "Email", "WhatsApp", "SMS", "Facebook", "Instagram"]),
    date_heure: dateTime.optional(), duree: z.number().int().nonnegative().optional().describe("Durée en minutes"),
    resultat: z.enum(["Pas de réponse", "Répondu", "Intéressé", "Non intéressé", "Relance", ""]).optional(),
    notes: z.string().optional(),
  },
}, async args => execute(() => callApi("POST", "interactions", args)));

server.registerTool("crm_record_followup", {
  title: "Enregistrer un suivi commercial complet",
  description: "Outil principal après un échange : retrouve ou crée le contact, enregistre l'interaction et programme facultativement la prochaine tâche dans une transaction unique.",
  inputSchema: {
    contact_id: z.string().uuid().optional().describe("Omettre seulement si le contact est nouveau"),
    assigned_to: userId.optional(),
    contact: z.object({
      prenom: z.string().optional(), nom: z.string().optional(), entreprise: z.string().optional(),
      email: z.string().email().optional(), telephone: z.string().optional(),
      statut: z.enum(["Nouveau", "En cours", "Converti", "Perdu"]).optional(),
      interet: z.enum(["", "Intéressé", "Non intéressé"]).optional(),
      pays: z.enum(["France", "Israël"]).optional().describe("Obligatoire pour un nouveau contact : France = Epiderme AI ; Israël = Epiderm AI"), secteur_activite: z.string().optional(), notes_entreprise: z.string().optional(), site_web: z.string().optional(),
      instagram: z.string().max(500).optional(), facebook: z.string().max(500).optional(),
      linkedin: z.string().max(500).optional(), twitter: z.string().max(500).optional(),
      tags: z.array(z.string()).optional(),
    }).default({}),
    interaction: z.object({
      type: z.enum(["Appel", "Email", "WhatsApp", "SMS", "Facebook", "Instagram"]),
      date_heure: dateTime.optional(), duree: z.number().int().nonnegative().optional(),
      resultat: z.enum(["Pas de réponse", "Répondu", "Intéressé", "Non intéressé", "Relance", ""]).optional(),
      notes: z.string().optional(),
    }),
    task: z.object({
      titre: z.string().min(1), description: z.string().optional(), date_echeance: dateTime,
    }).optional(),
  },
}, async args => execute(() => callApi("POST", "followups", args)));

server.registerTool("crm_create_task", {
  title: "Créer une tâche commerciale",
  description: "Crée une action planifiée pour un commercial, liée ou non à un prospect.",
  inputSchema: {
    titre: z.string().min(1), description: z.string().optional(), date_echeance: dateTime.optional(),
    contact_id: z.string().uuid().optional(), assigned_to: z.string().uuid().optional(),
  },
}, async args => execute(() => callApi("POST", "tasks", args)));

server.registerTool("crm_complete_task", {
  title: "Terminer une tâche",
  description: "Marque une tâche comme terminée après confirmation qu'elle a réellement été effectuée.",
  inputSchema: { task_id: z.string().uuid() },
}, async ({ task_id }) => execute(() => callApi("PATCH", `tasks/${task_id}/complete`, {})));

server.registerTool("crm_assign_contacts", {
  title: "Affecter des prospects et organiser leur traitement",
  description: "Affecte des prospects à un commercial, transfère leurs actions ouvertes et peut créer une liste d'appels et une tâche. Demander confirmation avant une affectation en masse.",
  inputSchema: {
    contact_ids: z.array(z.string().uuid()).min(1).max(500), assigned_to: userId,
    add_to_call_list: z.boolean().default(true), call_notes: z.string().optional(),
    task: z.object({ titre: z.string().min(1), description: z.string().optional(), date_echeance: dateTime.optional() }).optional(),
  },
}, async args => execute(() => callApi("POST", "assignments", args)));

server.registerTool("crm_get_work_plan", {
  title: "Obtenir le planning commercial",
  description: "Retourne les tâches, relances et appels à effectuer pour un utilisateur entre deux dates. Adapté aux briefs quotidiens, hebdomadaires et mensuels.",
  inputSchema: { user_id: userId.optional(), from: dateTime, to: dateTime },
}, async args => execute(() => callApi("GET", "work", undefined, args)));

server.registerTool("crm_get_user_report", {
  title: "Obtenir un rapport d'activité",
  description: "Calcule le portefeuille, les interactions, les conversions, les tâches et le temps travaillé d'un commercial sur une période.",
  inputSchema: { user_id: userId.optional(), from: dateTime, to: dateTime },
}, async args => execute(() => callApi("GET", "reports", undefined, args)));

const table = z.string().regex(/^[a-z_]+$/).describe("Nom de table renvoyé par crm_list_tables");
const recordId = z.string().uuid().describe("Identifiant UUID de l'élément");
const values = z.record(z.unknown()).describe("Colonnes et valeurs, selon crm_describe_table");

server.registerTool("crm_list_tables", {
  title: "Lister les données du CRM",
  description: "Retourne toutes les tables accessibles en lecture et écriture : clients, devis, factures, SEO, contenus, etc.",
  inputSchema: {},
}, async () => execute(() => callApi("GET", "data")));

server.registerTool("crm_describe_table", {
  title: "Voir la structure d'une table",
  description: "Retourne les colonnes, types et champs obligatoires. À appeler avant une création ou une modification.",
  inputSchema: { table },
}, async args => execute(() => callApi("GET", `data/${args.table}/schema`)));

server.registerTool("crm_list_records", {
  title: "Lire des éléments",
  description: "Liste les éléments d'une table, avec filtres d'égalité (equals) ou de texte contenu (contains).",
  inputSchema: {
    table,
    equals: z.record(z.string()).optional(), contains: z.record(z.string()).optional(),
    order: z.string().optional().describe("Colonne de tri"), ascending: z.boolean().optional(),
    limit: z.number().int().min(1).max(200).default(50), offset: z.number().int().min(0).default(0),
  },
}, async ({ table: name, equals, contains, order, ascending, limit, offset }) => execute(() => callApi("GET", `data/${name}`, undefined, {
  order, ascending: ascending === undefined ? undefined : String(ascending), limit, offset,
  ...Object.fromEntries(Object.entries(equals || {}).map(([key, value]) => [`eq.${key}`, value])),
  ...Object.fromEntries(Object.entries(contains || {}).map(([key, value]) => [`ilike.${key}`, value])),
})));

server.registerTool("crm_get_record", {
  title: "Lire un élément",
  description: "Retourne un élément précis d'une table.",
  inputSchema: { table, id: recordId },
}, async args => execute(() => callApi("GET", `data/${args.table}/${args.id}`)));

server.registerTool("crm_create_record", {
  title: "Ajouter un élément",
  description: "Ajoute un client, devis, facture, dépense, contenu, etc. Vérifier d'abord l'absence de doublon.",
  inputSchema: { table, values },
}, async args => execute(() => callApi("POST", `data/${args.table}`, { values: args.values })));

server.registerTool("crm_update_record", {
  title: "Modifier un élément",
  description: "Met à jour uniquement les colonnes fournies.",
  inputSchema: { table, id: recordId, values },
}, async args => execute(() => callApi("PATCH", `data/${args.table}/${args.id}`, { values: args.values })));

server.registerTool("crm_delete_record", {
  title: "Supprimer un élément",
  description: "Suppression définitive, pouvant entraîner celle des éléments liés. Uniquement après confirmation explicite de l'utilisateur.",
  inputSchema: { table, id: recordId, confirm: z.literal(true).describe("true après confirmation de l'utilisateur") },
  annotations: { destructiveHint: true },
}, async args => execute(() => callApi("DELETE", `data/${args.table}/${args.id}`)));

server.registerTool("crm_list_sheets", {
  title: "Lister les fichiers Google Sheets",
  description: "Titre, lien et client de chaque fichier Google Sheets enregistre dans le CRM (lecture seule).",
  inputSchema: {},
}, async () => execute(() => callApi("GET", "sheets")));

const seoKind = z.enum(["google_seo", "google_genai"]).default("google_seo").describe("google_seo : Search Console + Analytics ; google_genai : performance IA generative de Google");

server.registerTool("crm_list_seo_snapshots", {
  title: "Historique des tirages SEO / GEO",
  description: "Chaque tirage avec sa date, sa periode et ses totaux (clics, impressions, position, sessions...). Sert a comparer l'evolution.",
  inputSchema: { kind: seoKind, limit: z.number().int().min(1).max(200).default(30) },
}, async args => execute(() => callApi("GET", "seo", undefined, args)));

server.registerTool("crm_get_seo_report", {
  title: "Detail d'un tirage SEO / GEO",
  description: "Sans report : liste les rapports disponibles. Avec report (ex. \"GSC requêtes\") : positions, clics et impressions ligne par ligne.",
  inputSchema: {
    snapshot_id: z.string().default("latest").describe("Identifiant du tirage, ou latest"),
    kind: seoKind, report: z.string().optional(), search: z.string().optional().describe("Mot cle recherche dans les lignes"),
    limit: z.number().int().min(1).max(1000).default(100), offset: z.number().int().min(0).default(0),
  },
}, async ({ snapshot_id, ...query }) => execute(() => callApi("GET", `seo/${encodeURIComponent(snapshot_id)}`, undefined, query)));

const platform = z.enum(["chatgpt_ads", "google_ads"]).default("chatgpt_ads");

server.registerTool("crm_get_ads_stats", {
  title: "Statistiques publicitaires",
  description: "Depense, impressions, clics, CTR, CPC, CPM, conversions, regroupes par jour, heure, jour x heure, campagne, annonce, mot cle, appareil ou pays. Lecture seule.",
  inputSchema: {
    platform,
    group: z.enum(["day", "hour", "date_hour", "weekday_hour", "campaign", "ad", "keyword", "search_term", "device", "country"]).default("day"),
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    campaign: z.string().optional(),
    sort: z.enum(["label", "impressions", "clicks", "spend", "conversions", "ctr", "cpc", "cpm", "cpa", "cvr"]).optional(),
    ascending: z.boolean().optional(), limit: z.number().int().min(1).max(1000).default(200),
  },
}, async ({ ascending, ...query }) => execute(() => callApi("GET", "ads", undefined, { ...query, ascending: ascending === undefined ? undefined : String(ascending) })));

server.registerTool("crm_sync_inbound", {
  title: "Importer les nouveaux prospects inbound",
  description: "Lit les nouveaux formulaires ranges dans le dossier Gmail prevu et cree ou complete les contacts. Aucun email n'est envoye.",
  inputSchema: {},
}, async () => execute(() => callApi("POST", "sync/inbound", {})));

server.registerTool("crm_sync_seo", {
  title: "Faire un nouveau tirage SEO",
  description: "Interroge Search Console et Analytics et enregistre un tirage date (au plus un toutes les 10 minutes).",
  inputSchema: { days: z.number().int().min(7).max(487).default(28) },
}, async args => execute(() => callApi("POST", "sync/seo", args)));

server.registerTool("crm_sync_ads", {
  title: "Actualiser les statistiques publicitaires",
  description: "Relit les statistiques chez la regie (au plus une fois toutes les 5 minutes). Ne modifie ni campagne ni budget.",
  inputSchema: { platform, days: z.number().int().min(1).max(364).default(90) },
}, async args => execute(() => callApi("POST", "sync/ads", args)));

const transport = new StdioServerTransport();
await server.connect(transport);

process.on("SIGINT", async () => {
  await server.close();
  process.exit(0);
});
