import { test, expect } from "@playwright/test";
import { mkdirSync } from "node:fs";
const client = {
  id: "11111111-2222-4333-8444-555555555555",
  entreprise: "Atelier Horizon",
  prenom: "Camille",
  nom: "Martin",
  email: "fixture@example.invalid",
};
test.beforeEach(async ({ page }) => {
  await page.route("https://fixture.supabase.co/**", async (route) => {
    const url = new URL(route.request().url());
    const table = url.pathname.split("/").pop();
    const rows: Record<string, unknown> = {
      clients: [client],
      qonto_transactions: [
        {
          id: "one",
          legal_entity: "webfityou",
          date_paiement: "2026-12-01",
          libelle: "Prestation Atelier Horizon",
          montant_cents: 120000,
          side: "credit",
          revenue_ht_cents: 120000,
          internal_transfer: false,
        },
        {
          id: "two",
          legal_entity: "digital-ia",
          date_paiement: "2026-12-02",
          libelle: "Projet Digital IA",
          montant_cents: 240000,
          side: "credit",
          revenue_ht_cents: 200000,
          internal_transfer: false,
        },
      ],
      qonto_sync_state: [],
      vat_year_settings: null,
      client_reports: [],
      seo_metrics: [],
      client_sites: [],
      client_geo_checks: [],
      editorial_calendar_items: [],
      client_recurring_emails: [],
      social_metrics: [
        {
          id: "orphan-social-metric",
          date: "2026-12-01",
          reseau: "instagram",
          nombre_posts: null,
          nombre_visuels_fournis: 2,
          nombre_articles_blog_publies: null,
          client_id: "deleted-client",
          clients: null,
        },
      ],
    };
    let body = rows[table!] ?? [];
    if (table === "clients" && url.searchParams.has("id")) body = client;
    if (table === "qonto-sync")
      body = {
        configured:
          JSON.parse(route.request().postData() ?? "{}").entity === "webfityou",
      };
    if (route.request().method() === "POST" && table !== "qonto-sync")
      body = table === "client_reports" ? { id: "report-id" } : { id: "saved" };
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(body),
    });
  });
});
test("Finance filters both entities and remains usable on mobile", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/tests/preview.html");
  await expect(page.getByText("Prestation Atelier Horizon")).toBeVisible();
  await page
    .getByLabel("Entreprise", { exact: true })
    .selectOption("digital-ia");
  await expect(page.getByText("Prestation Atelier Horizon")).toHaveCount(0);
  await expect(page.getByText("Projet Digital IA")).toBeVisible();
  await page.getByLabel("Entreprise", { exact: true }).selectOption("all");
  mkdirSync("/workspace/artifacts", { recursive: true });
  await page.screenshot({
    path: "/workspace/artifacts/finance-desktop.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: "/workspace/artifacts/finance-mobile.png",
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(errors).toEqual([]);
});
test("Monthly PDF generates, archives and downloads without metrics", async ({
  page,
}) => {
  await page.goto("/tests/preview.html?page=reports");
  await page.getByRole("combobox", { name: "Client", exact: true }).selectOption(client.id);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Générer le PDF" }).click();
  const pdf = await download;
  await pdf.saveAs("/workspace/artifacts/rapport-client-sans-mesures.pdf");
  await expect(page.getByRole("alert")).toHaveCount(0);
});
test("Recurring email form stays in preparation until explicit send", async ({
  page,
}) => {
  const sends: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("send-email")) sends.push(r.url());
  });
  await page.goto("/tests/preview.html?page=emails");
  await page.getByText("Créer un suivi récurrent").click();
  await page.getByRole("combobox", { name: "Client", exact: true }).selectOption(client.id);
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  expect(sends).toEqual([]);
});
test("Social activity stays usable when a client has been deleted", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/tests/preview.html?page=social");
  await expect(page.getByText("Client supprimé")).toBeVisible();
  await expect(page.getByText("2", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("NaN")).toHaveCount(0);
  expect(errors).toEqual([]);
});
