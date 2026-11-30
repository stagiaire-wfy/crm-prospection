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

  const login = Deno.env.get('QONTO_LOGIN')?.trim();
  const secret = Deno.env.get('QONTO_SECRET_KEY')?.trim();
  if (!login || !secret) return reply({ error: 'Clé API Qonto non configurée (QONTO_LOGIN / QONTO_SECRET_KEY).' }, 503);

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
      transactions.push(...await fetchAll('transactions', auth, `&side=debit&iban=${account.iban}`));
    }
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data, error } = await admin.rpc('qonto_import', {
      p: { clients, client_invoices, quotes, credit_notes }, p_brand: BRAND_WEBFITYOU,
    });
    if (error) throw new Error(error.message);
    const paiements = await admin.rpc('qonto_import_transactions', { p: transactions, p_brand: BRAND_WEBFITYOU });
    if (paiements.error) throw new Error(paiements.error.message);
    return reply({ ...data, paiements: paiements.data, ignores });
  } catch (error) {
    return reply({ error: (error as Error).message }, 502);
  }
});
