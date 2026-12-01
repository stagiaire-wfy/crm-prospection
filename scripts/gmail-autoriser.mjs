#!/usr/bin/env node
// Autorise une boîte Gmail avec la portée « gmail.modify » (lecture + envoi) et enregistre
// le jeton dans les secrets Supabase. Aucun secret n'est affiché ni conservé sur le disque.
//
//   node scripts/gmail-autoriser.mjs                 → boîte principale (secrets GMAIL_*)
//   node scripts/gmail-autoriser.mjs GMAIL_ISRAEL    → boîte Israël (secrets GMAIL_ISRAEL_*)
//   Ajouter le chemin du fichier client_secret_….json pour éviter la saisie manuelle.
import { createServer } from 'node:http';
import { createHash, randomBytes } from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

const PROJECT_REF = 'yibkdhmamtatyzsrqhia';
const SCOPE = 'https://www.googleapis.com/auth/gmail.modify';
const PORT = 53682;
const REDIRECT = `http://localhost:${PORT}/`;

const args = process.argv.slice(2);
const jsonPath = args.find(a => a.endsWith('.json'));
const prefix = args.find(a => !a.endsWith('.json')) || 'GMAIL';
const stop = message => { console.error(`\n${message}\nRien n'a été enregistré.`); process.exit(1); };
if (!/^GMAIL(_[A-Z0-9]+)*$/.test(prefix)) stop(`Préfixe invalide : ${prefix}`);

const ask = (question, hidden = false) => new Promise(resolve => {
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  rl.question(question, answer => { rl.close(); if (hidden) process.stdout.write('\n'); resolve(answer.trim()); });
  if (hidden) rl._writeToOutput = () => {};
});

let clientId, clientSecret;
if (jsonPath) {
  const file = JSON.parse(readFileSync(jsonPath, 'utf8'));
  ({ client_id: clientId, client_secret: clientSecret } = file.installed || file.web || {});
} else {
  clientId = await ask('ID client OAuth Google : ');
  clientSecret = await ask('Code secret du client (invisible) : ', true);
}
if (!clientId || !clientSecret) stop('ID client ou code secret manquant.');

const state = randomBytes(16).toString('hex');
const verifier = randomBytes(48).toString('base64url');
const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
authUrl.search = new URLSearchParams({
  client_id: clientId, redirect_uri: REDIRECT, response_type: 'code', scope: SCOPE,
  access_type: 'offline', prompt: 'consent select_account', state,
  code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256',
});

const code = await new Promise((resolve, reject) => {
  const server = createServer((req, res) => {
    const url = new URL(req.url, REDIRECT);
    if (url.searchParams.get('state') !== state) { res.writeHead(404).end(); return; }
    const received = url.searchParams.get('code');
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', Connection: 'close' });
    res.end(received ? 'Autorisation reçue. Revenez au terminal.' : 'Autorisation refusée.');
    server.close();
    clearTimeout(timer);
    if (received) resolve(received); else reject(new Error(url.searchParams.get('error') || 'refus'));
  });
  const timer = setTimeout(() => { server.close(); reject(new Error('délai de 5 minutes dépassé')); }, 300_000);
  server.on('error', reject);
  server.listen(PORT, () => {
    console.log(`\nConnectez-vous avec la boîte à afficher dans le CRM :\n\n${authUrl}\n`);
    spawn('open', [authUrl.toString()], { stdio: 'ignore' }).on('error', () => {});
  });
}).catch(error => stop(`Autorisation interrompue : ${error.message}`));

const response = await fetch('https://oauth2.googleapis.com/token', {
  method: 'POST',
  body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, code, code_verifier: verifier, redirect_uri: REDIRECT, grant_type: 'authorization_code' }),
});
const token = await response.json().catch(() => ({}));
if (!token.refresh_token) stop(`Google a refusé : ${token.error_description || token.error || response.status}`);
if (!String(token.scope).split(' ').includes(SCOPE)) stop('La case d\'accès à Gmail n\'a pas été cochée.');

const profileResponse = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/profile', { headers: { Authorization: `Bearer ${token.access_token}` } });
const profile = await profileResponse.json().catch(() => ({}));
if (!profile.emailAddress) stop(`Lecture de la boîte impossible : ${profile.error?.message || profileResponse.status}`);

const confirm = await ask(`\nBoîte autorisée : ${profile.emailAddress}\nL'enregistrer pour ${prefix} ? (o/N) `);
if (confirm.toLowerCase() !== 'o') stop('Annulé.');

// Fichier temporaire privé : évite de faire apparaître les secrets dans la liste des processus.
const dir = mkdtempSync(join(tmpdir(), 'gmail-'));
const envFile = join(dir, 'secrets.env');
let failed = false;
try {
  writeFileSync(envFile, `${prefix}_CLIENT_ID=${clientId}\n${prefix}_CLIENT_SECRET=${clientSecret}\n${prefix}_REFRESH_TOKEN=${token.refresh_token}\n`, { mode: 0o600 });
  execFileSync('supabase', ['secrets', 'set', '--env-file', envFile, '--project-ref', PROJECT_REF], { stdio: 'inherit' });
} catch {
  failed = true;
} finally {
  rmSync(dir, { recursive: true, force: true });
}
if (failed) stop('Supabase a refusé l\'enregistrement (essayez « supabase login »).');
console.log('\nTerminé. Dans le CRM, cliquez sur « Vérifier la connexion ».');
