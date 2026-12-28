// Lit clients, factures, devis et avoirs dans Qonto (lecture seule) et les importe dans le CRM.
// Secrets requis : QONTO_LOGIN et QONTO_SECRET_KEY (Qonto > Intégrations et partenariats > Clé API).
import { createClient } from 'npm:@supabase/supabase-js@2';

const BRAND_WEBFITYOU = '11111111-1111-4111-8111-111111111111';
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

class QontoError extends Error {
  constructor(resource: string, public status: number) { super(`Qonto ${resource} : erreur ${status}`); }
}

async function fetchAll(resource: string, auth: string, query = '') {
  const items: unknown[] = [];
  for (let page: number | null = 1; page; ) {
    const url = `https://thirdparty.qonto.com/v2/${resource}?per_page=100&page=${page}${query}`;
    const res = await fetch(url, { headers: { Authorization: auth } });
    if (!res.ok) throw new QontoError(resource, res.status);
    const data = await res.json();
    items.push(...data[resource]);
    page = data.meta?.next_page ?? null;
  }
  return items;
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const url = Deno.env.get('SUPABASE_URL')!;
  const caller = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: isAdmin } = await caller.rpc('is_wfy_admin');
  const { data: brand } = await caller.rpc('current_brand_id');
  if (!isAdmin || brand !== BRAND_WEBFITYOU) return reply({ error: 'Réservé aux administrateurs WebFitYou.' }, 403);

  let body: { entity?: string; action?: string } = {};
  try { body = await req.json(); } catch { /* Older clients send no body. */ }
  const entity = body.entity ?? 'webfityou';
  if (!['webfityou', 'digital-ia'].includes(entity)) return reply({ error: 'Entreprise inconnue.' }, 400);
  const prefix = entity === 'digital-ia' ? 'QONTO_DIGITAL_IA' : 'QONTO';
  const login = Deno.env.get(`${prefix}_LOGIN`)?.trim();
  const secret = Deno.env.get(`${prefix}_SECRET_KEY`)?.trim();
  if (body.action === 'status') return reply({ configured: Boolean(login && secret), entity });
  if (!login || !secret) return reply({ error: 'Clé API Qonto non configurée pour cette entreprise dans les secrets Supabase.' }, 503);

  try {
    const auth = `${login}:${secret}`;
    // Clients et factures sont indispensables : un refus ici signale une clé invalide.
    const clients = await fetchAll('clients', auth);
    const client_invoices = await fetchAll('client_invoices', auth);
    // Devis et avoirs : si la clé API n'y a pas accès, on synchronise le reste et on le signale.
    const ignores: string[] = [];
    const optional = (resource: string) => fetchAll(resource, auth).catch(error => {
      if (!(error instanceof QontoError) || ![401, 403].includes(error.status)) throw error;
      ignores.push(resource);
      return [];
    });
    const quotes = await optional('quotes');
    const credit_notes = await optional('credit_notes');
    // Paiements sortants de chaque compte bancaire.
    const org = await fetch('https://thirdparty.qonto.com/v2/organization', { headers: { Authorization: auth } });
    if (!org.ok) throw new QontoError('organization', org.status);
    const transactions: unknown[] = [];
    for (const account of (await org.json()).organization.bank_accounts) {
      transactions.push(...await fetchAll('transactions', auth, `&iban=${encodeURIComponent(account.iban)}`));
    }
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data, error } = await admin.rpc('qonto_import_all', {
      p: { clients, client_invoices, quotes, credit_notes, transactions }, p_brand: BRAND_WEBFITYOU, p_entity: entity,
    });
    if (error) throw new Error(error.message);
    return reply({ ...data, entity, ignores });
  } catch (error) {
    return reply({ error: (error as Error).message }, 502);
  }
});
