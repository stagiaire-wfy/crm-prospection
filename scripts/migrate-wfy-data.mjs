// Copie les données de Crm-wfy (source) vers CRM-Prospection (cible).
// Usage (les clés restent dans votre terminal, jamais dans le dépôt) :
//   SRC_URL=https://hlljiphdhzmmbulpztmf.supabase.co SRC_SERVICE_KEY=... \
//   DST_URL=https://yibkdhmamtatyzsrqhia.supabase.co DST_SERVICE_KEY=... \
//   node scripts/migrate-wfy-data.mjs [--dry-run]
import { createClient } from '@supabase/supabase-js';

const { SRC_URL, SRC_SERVICE_KEY, DST_URL, DST_SERVICE_KEY } = process.env;
if (!SRC_URL || !SRC_SERVICE_KEY || !DST_URL || !DST_SERVICE_KEY) {
  console.error('Variables manquantes : SRC_URL, SRC_SERVICE_KEY, DST_URL, DST_SERVICE_KEY');
  process.exit(1);
}
const dryRun = process.argv.includes('--dry-run');
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const src = createClient(SRC_URL, SRC_SERVICE_KEY, opts);
const dst = createClient(DST_URL, DST_SERVICE_KEY, opts);

// Comptes de la source -> comptes de la cible (null = champ vidé, compte assistant non migré).
const SRC_ADMIN_EMAIL = 'webfityou@gmail.com';
const DST_ADMIN_EMAIL = 'contact@webfityou.com';
const SRC_ASSISTANT_EMAIL = 'yaniv.benlolo@gmail.com';

// Ordre = dépendances des clés étrangères.
const TABLES = [
  'clients', 'produits', 'company_settings', 'cahiers_des_charges', 'client_todos', 'client_credentials',
  'client_files', 'devis', 'devis_lignes', 'factures', 'factures_lignes', 'abonnements', 'contrats', 'rappels',
  'seo_metrics', 'seo_reports', 'social_metrics', 'editorial_calendar_items', 'echanges',
  'email_templates', 'email_campaigns', 'email_campaign_recipients', 'email_logs',
];

async function userIdByEmail(client, email) {
  for (let page = 1; page < 20; page++) {
    const { data, error } = await client.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const hit = data.users.find(u => u.email?.toLowerCase() === email.toLowerCase());
    if (hit) return hit.id;
    if (data.users.length < 200) break;
  }
  throw new Error(`Utilisateur introuvable : ${email}`);
}

const srcAdminId = await userIdByEmail(src, SRC_ADMIN_EMAIL);
const srcAssistantId = await userIdByEmail(src, SRC_ASSISTANT_EMAIL).catch(() => null);
const dstAdminId = await userIdByEmail(dst, DST_ADMIN_EMAIL);

const remap = value => {
  if (value === srcAdminId) return dstAdminId;
  if (srcAssistantId && value === srcAssistantId) return null;
  return value;
};

// Identités uniformes : « Prénom » et « NOM ».
const prenomFmt = v => (v ?? '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('fr-FR').replace(/(^|[\s'’-])(\p{L})/gu, (_m, sep, l) => sep + l.toLocaleUpperCase('fr-FR'));
const nomFmt = v => (v ?? '').trim().replace(/\s+/g, ' ').toLocaleUpperCase('fr-FR');

async function readAll(table) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await src.from(table).select('*').range(from, from + 999);
    if (error) throw new Error(`${table}: ${error.message}`);
    rows.push(...data);
    if (data.length < 1000) break;
  }
  return rows;
}

for (const table of TABLES) {
  const rows = (await readAll(table)).map(row =>
    Object.fromEntries(Object.entries(row).map(([k, v]) => [k, typeof v === 'string' ? remap(v) : v])),
  ).map(row => table === 'clients' ? { ...row, prenom: prenomFmt(row.prenom), nom: nomFmt(row.nom) } : row);
  if (!dryRun && rows.length) {
    for (let i = 0; i < rows.length; i += 200) {
      const { error } = await dst.from(table).upsert(rows.slice(i, i + 200), { onConflict: 'id' });
      if (error) throw new Error(`${table}: ${error.message}`);
    }
  }
  console.log(`${dryRun ? '[simulation] ' : ''}${table}: ${rows.length} ligne(s)`);
}

// Fichiers du bucket `documents` (mêmes chemins, pour que les liens enregistrés restent valides).
async function listFiles(prefix = '') {
  const { data, error } = await src.storage.from('documents').list(prefix, { limit: 1000 });
  if (error) throw error;
  const files = [];
  for (const item of data) {
    const path = prefix ? `${prefix}/${item.name}` : item.name;
    if (item.id) files.push(path); else files.push(...await listFiles(path));
  }
  return files;
}

const files = await listFiles();
for (const path of files) {
  if (!dryRun) {
    const { data, error } = await src.storage.from('documents').download(path);
    if (error) throw new Error(`download ${path}: ${error.message}`);
    const { error: upErr } = await dst.storage.from('documents').upload(path, data, { upsert: true, contentType: data.type });
    if (upErr) throw new Error(`upload ${path}: ${upErr.message}`);
  }
  console.log(`${dryRun ? '[simulation] ' : ''}fichier: ${path}`);
}
console.log(dryRun ? 'Simulation terminée, rien n\'a été écrit.' : 'Migration terminée.');
