// Accès générique aux données du CRM pour les agents.
// L'API utilise service_role (RLS contournée) : l'isolation par marque est assurée ICI.
import { SupabaseClient } from "npm:@supabase/supabase-js@2";

// Liste blanche. Chaque table doit posséder `id` et `brand_id`.
// Volontairement exclus : clés API, journaux, profils, droits, marques,
// expéditeurs email et app_settings (secrets et gestion des accès).
export const DATA_TABLES = [
  // Prospection
  "contacts", "interactions", "taches", "relances", "liste_appels", "objectifs",
  "sessions_travail", "recaps_journaliers", "contact_documents", "ai_enrichments",
  "templates", "scripts_phoning", "email_sequences", "email_sequence_enrollments",
  "lead_draw_tracking",
  // Clients et facturation
  "clients", "produits", "company_settings", "devis", "devis_lignes", "factures",
  "factures_lignes", "abonnements", "contrats", "rappels", "depenses",
  "cahiers_des_charges", "client_todos", "client_credentials", "client_files", "echanges",
  "client_reports", "client_report_events",
  // Marketing, SEO, contenus
  "seo_metrics", "seo_reports", "social_metrics", "editorial_calendar_items",
  "email_templates", "email_campaigns", "email_campaign_recipients", "email_logs",
  "own_visibility_checks", "ad_campaigns", "ad_stats", "client_sites", "client_site_stats",
  "blog_drafts", "blog_topics", "automation_workflows",
  // Entretiens
  "interviews", "interview_questions", "interview_recordings",
];

// Colonnes liées à une autre fiche : la cible doit appartenir à la même marque.
const REFERENCES: Record<string, string> = {
  contact_id: "contacts", interaction_id: "interactions", tache_id: "taches",
  sequence_id: "email_sequences", client_id: "clients", produit_id: "produits",
  devis_id: "devis", related_devis_id: "devis", facture_id: "factures",
  related_facture_id: "factures", related_report_id: "seo_reports",
  report_id: "client_reports", site_id: "client_sites", interview_id: "interviews",
  topic_id: "blog_topics",
};

const USER_COLUMNS = ["user_id", "assigned_to", "created_by", "created_by_user_id", "assigned_to_user_id", "uploaded_by_user_id"];

export function referencedTable(table: string, column: string): string | null {
  if (column === "campaign_id") return table === "ad_stats" ? "ad_campaigns" : "email_campaigns";
  if (column === "template_id") return table === "email_campaigns" ? "email_templates" : "templates";
  return REFERENCES[column] || null;
}

export const isUserColumn = (column: string) => USER_COLUMNS.includes(column);

const SECRET_COLUMN = /valeur|password|mot_de_passe|secret|token/i;

// Évite d'écrire des mots de passe clients dans le journal d'audit.
export function redact(table: string, row: Record<string, unknown>) {
  if (table !== "client_credentials") return row;
  return Object.fromEntries(Object.entries(row).map(([key, value]) => [key, SECRET_COLUMN.test(key) ? "[masqué]" : value]));
}

// Structure des colonnes, lue dans la description OpenAPI de PostgREST.
export async function describeTable(supabaseUrl: string, serviceKey: string, table: string) {
  const res = await fetch(`${supabaseUrl}/rest/v1/`, {
    headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, Accept: "application/openapi+json" },
  });
  if (!res.ok) throw new Error("Impossible de lire la structure de la base.");
  const definition = (await res.json())?.definitions?.[table];
  if (!definition) return null;
  return { table, required: definition.required || [], columns: definition.properties || {} };
}

export async function belongsToBrand(service: SupabaseClient, table: string, id: string, brandId: string) {
  const { data, error } = await service.from(table).select("id").eq("id", id).eq("brand_id", brandId).maybeSingle();
  return !error && Boolean(data);
}
