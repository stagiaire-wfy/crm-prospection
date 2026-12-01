/*
  # Automatisation reliée aux clients, fichiers Google Sheets et connexion Google (SEO)

  - automation_workflows : client associé et lien direct vers n8n.
  - automation_sheets : fichiers Google Sheets (titre, lien, client).
  - integration_connections : jetons et clés, lisibles par les fonctions serveur uniquement.
  - seo_snapshots, ads_stats : historique SEO / GEO et statistiques publicitaires.
  Rien n'est supprimé : les anciennes tables du blog restent en place.
*/

ALTER TABLE public.automation_workflows
  ADD COLUMN IF NOT EXISTS client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS url text;

CREATE TABLE IF NOT EXISTS public.automation_sheets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  titre text NOT NULL,
  url text NOT NULL CHECK (url ~* '^https://'),
  client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL,
  brand_id uuid NOT NULL DEFAULT public.current_brand_id() REFERENCES public.brands(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_automation_sheets_brand ON public.automation_sheets(brand_id);
CREATE INDEX IF NOT EXISTS idx_automation_sheets_client ON public.automation_sheets(client_id);
CREATE INDEX IF NOT EXISTS idx_automation_workflows_client ON public.automation_workflows(client_id);

ALTER TABLE public.automation_sheets ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "wfy_admin_all" ON public.automation_sheets;
CREATE POLICY "wfy_admin_all" ON public.automation_sheets FOR ALL TO authenticated
  USING (public.is_wfy_admin() AND brand_id = public.current_brand_id())
  WITH CHECK (public.is_wfy_admin() AND brand_id = public.current_brand_id());

-- Connexions aux services (jetons Google, clé ChatGPT Ads).
-- Aucune politique : ni le navigateur ni l'API publique ne peuvent les lire.
CREATE TABLE IF NOT EXISTS public.integration_connections (
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  service text NOT NULL CHECK (service IN ('google_seo', 'google_ads', 'chatgpt_ads')),
  secret text,
  email text,
  info jsonb NOT NULL DEFAULT '{}'::jsonb,
  oauth_state text,
  state_expires_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (brand_id, service)
);
ALTER TABLE public.integration_connections ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.integration_connections FROM anon, authenticated;

-- Chaque tirage SEO / GEO est conservé avec sa date, pour comparer dans le temps.
CREATE TABLE IF NOT EXISTS public.seo_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL DEFAULT public.current_brand_id() REFERENCES public.brands(id),
  kind text NOT NULL CHECK (kind IN ('google_seo', 'google_genai')),
  pulled_at timestamptz NOT NULL DEFAULT now(),
  period_start date,
  period_end date,
  totals jsonb NOT NULL DEFAULT '{}'::jsonb,
  sheets jsonb NOT NULL DEFAULT '[]'::jsonb
);
CREATE INDEX IF NOT EXISTS idx_seo_snapshots_lookup ON public.seo_snapshots(brand_id, kind, pulled_at DESC);

-- Statistiques publicitaires détaillées (hour = -1 pour les lignes journalières).
CREATE TABLE IF NOT EXISTS public.ads_stats (
  brand_id uuid NOT NULL DEFAULT public.current_brand_id() REFERENCES public.brands(id),
  platform text NOT NULL CHECK (platform IN ('chatgpt_ads', 'google_ads')),
  level text NOT NULL,
  entity_id text NOT NULL,
  day date NOT NULL,
  hour smallint NOT NULL DEFAULT -1 CHECK (hour BETWEEN -1 AND 23),
  entity_name text,
  campaign_name text,
  impressions bigint NOT NULL DEFAULT 0,
  clicks bigint NOT NULL DEFAULT 0,
  spend numeric(14, 4) NOT NULL DEFAULT 0,
  conversions numeric(14, 4) NOT NULL DEFAULT 0,
  extra jsonb NOT NULL DEFAULT '{}'::jsonb,
  synced_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (brand_id, platform, level, entity_id, day, hour)
);
CREATE INDEX IF NOT EXISTS idx_ads_stats_day ON public.ads_stats(brand_id, platform, level, day);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['seo_snapshots', 'ads_stats'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS "wfy_admin_all" ON public.%I', t);
    EXECUTE format('CREATE POLICY "wfy_admin_all" ON public.%I FOR ALL TO authenticated USING (public.is_wfy_admin() AND brand_id = public.current_brand_id()) WITH CHECK (public.is_wfy_admin() AND brand_id = public.current_brand_id())', t);
  END LOOP;
END $$;
