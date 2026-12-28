import { nextOccurrence } from "../src/admin/lib/recurrence";
import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { totals, vatProgress, type Movement } from "../src/admin/lib/finance";
const row = (patch: Partial<Movement>): Movement => ({
  id: "1",
  legal_entity: "webfityou",
  date_paiement: "2026-01-01",
  libelle: "Test",
  montant_cents: 10000,
  side: "credit",
  revenue_ht_cents: null,
  revenue_note: null,
  internal_transfer: false,
  ...patch,
});
test("Treasury excludes internal transfers and VAT excludes SASU and unqualified credits", () => {
  const rows = [
    row({ revenue_ht_cents: 8000 }),
    row({ id: "2", legal_entity: "digital-ia", revenue_ht_cents: 10000 }),
    row({ id: "3", side: "debit", montant_cents: 2000 }),
    row({ id: "4", internal_transfer: true }),
    row({ id: "5" }),
  ];
  assert.deepEqual(totals(rows), { income: 30000, expense: 2000, net: 28000 });
  assert.deepEqual(vatProgress(rows, 1000, 10000), {
    revenue: 9000,
    pending: 1,
    remaining: 1000,
    percent: 90,
  });
  assert.equal(vatProgress(rows, 5000, 10000).remaining, -3000);
  assert.equal(vatProgress([], 0, null).remaining, null);
});
test("Migration and Qonto imports isolate entities, preserve classifications and roll back failures", async () => {
  const db = new PGlite();
  await db.exec(`CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role;
 CREATE FUNCTION current_brand_id() RETURNS uuid LANGUAGE sql AS $$ SELECT '11111111-1111-4111-8111-111111111111'::uuid $$;
 CREATE FUNCTION is_wfy_admin() RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
 CREATE TABLE brands(id uuid primary key,name text);INSERT INTO brands VALUES(current_brand_id(),'WebFitYou');
 CREATE TYPE facture_status AS ENUM ('payee','annulee','brouillon','en_retard','envoyee'); CREATE TYPE devis_status AS ENUM('accepte','refuse','expire','envoye');
 CREATE TABLE clients(id uuid primary key default gen_random_uuid(),brand_id uuid,qonto_id text,prenom text,nom text,entreprise text,email text,telephone text,siret text,tva_intracom text,adresse text,code_postal text,ville text,statut text);
 CREATE TABLE factures(id uuid primary key default gen_random_uuid(),brand_id uuid,client_id uuid,numero text,qonto_id text,qonto_url text,date_emission date,date_echeance date,statut facture_status,total_ht integer,total_ttc integer,tva_pourcent numeric,paid_at timestamptz,objet text,avoir_ttc integer default 0);
 CREATE UNIQUE INDEX factures_brand_numero_key ON factures(brand_id,numero);
 CREATE TABLE devis(id uuid primary key default gen_random_uuid(),brand_id uuid,client_id uuid,numero text,qonto_id text,qonto_url text,date_emission date,date_validite date,statut devis_status,total_ht integer,total_ttc integer);
 CREATE UNIQUE INDEX devis_brand_numero_key ON devis(brand_id,numero);
 CREATE TABLE contrats(id uuid,brand_id uuid);CREATE TABLE abonnements(id uuid,brand_id uuid);CREATE TABLE depenses(id uuid,brand_id uuid);
 CREATE TABLE qonto_sync_state(brand_id uuid primary key,synced_at timestamptz);
 CREATE TABLE qonto_transactions(id text primary key,brand_id uuid,date_paiement date,libelle text,montant_cents integer,type_operation text,nature text);
 `);
  const migration = readdirSync("supabase/migrations").find((x) =>
    x.endsWith("_gestion_entites_rapports.sql"),
  )!;
  await db.exec(readFileSync(`supabase/migrations/${migration}`, "utf8"));
  const fixture = {
    clients: [
      { id: "client-1", email: "fixture@example.invalid", name: "Fixture" },
    ],
    client_invoices: [
      {
        id: "invoice-1",
        client: { id: "client-1" },
        number: "2026-001",
        issue_date: "2026-01-05",
        due_date: "2026-02-05",
        total_amount: { value: "120.00" },
        vat_amount: { value: "20.00" },
        status: "paid",
        paid_at: "2026-02-01T10:00:00Z",
        items: [{ title: "Prestation" }],
      },
    ],
    transactions: [
      {
        id: "tx-1",
        side: "credit",
        status: "completed",
        settled_at: "2026-02-01T10:00:00Z",
        amount: "120.00",
        label: "Virement client",
      },
    ],
  };
  const sync = (entity: string, p = fixture) =>
    db.query("select qonto_import_all($1::jsonb,current_brand_id(),$2)", [
      JSON.stringify(p),
      entity,
    ]);
  await sync("webfityou");
  await sync("digital-ia");
  await sync("digital-ia");
  assert.equal((await db.query("select * from clients")).rows.length, 1);
  assert.equal((await db.query("select * from factures")).rows.length, 2);
  assert.equal(
    (await db.query("select * from qonto_transactions")).rows.length,
    2,
  );
  await db.exec(
    "update qonto_transactions set revenue_ht_cents=10000 where id='tx-1'",
  );
  await sync("webfityou");
  assert.equal(
    (
      await db.query<{ revenue_ht_cents: number }>(
        "select revenue_ht_cents from qonto_transactions where id='tx-1'",
      )
    ).rows[0].revenue_ht_cents,
    10000,
  );
  await db.query("select qonto_import($1::jsonb,current_brand_id())", [
    JSON.stringify(fixture),
  ]);
  const broken = {
    ...fixture,
    clients: [{ id: "new-client", email: "new@example.invalid" }],
    transactions: [{ ...fixture.transactions[0], amount: "invalid" }],
  };
  await assert.rejects(sync("digital-ia", broken));
  assert.equal(
    (await db.query("select * from clients where email='new@example.invalid'"))
      .rows.length,
    0,
  );
  await db.exec("set role anon");
  await assert.rejects(sync("webfityou"));
  await db.exec("reset role");
  await db.close();
});

test("Recurrence handles end of month and leap years", () => {
  assert.equal(nextOccurrence("2028-01-31", "monthly"), "2028-02-29");
  assert.equal(nextOccurrence("2028-02-29", "yearly"), "2029-02-28");
  assert.equal(nextOccurrence("2026-11-30", "quarterly"), "2027-02-28");
});
