/*
  # Modules croissance : SEO/GEO WebFitYou, publicité, sites clients, origine des contacts

  Tables réservées aux admins (public.is_wfy_admin()).
*/

-- Visibilité de WebFitYou : SEO classique (Google) et GEO (réponses des IA)
CREATE TABLE IF NOT EXISTS public.own_visibility_checks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  date date NOT NULL DEFAULT CURRENT_DATE,
  type text NOT NULL CHECK (type IN ('seo', 'geo')),
  moteur text NOT NULL,                 -- google, chatgpt, perplexity, gemini, ai_overviews, bing…
  requete text NOT NULL,                -- mot-clé (SEO) ou prompt posé à l'IA (GEO)
  position integer,                     -- rang SEO (null si absent)
  cite boolean NOT NULL DEFAULT false,  -- GEO : WebFitYou est-il cité ?
  url text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Campagnes publicitaires (Google Ads, ChatGPT Ads, Meta…) et leurs résultats quotidiens
CREATE TABLE IF NOT EXISTS public.ad_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plateforme text NOT NULL,             -- google_ads, chatgpt_ads, meta_ads, autre
  nom text NOT NULL,
  statut text NOT NULL DEFAULT 'active' CHECK (statut IN ('brouillon', 'active', 'pause', 'terminee')),
  budget_mensuel integer NOT NULL DEFAULT 0,  -- en centimes
  date_debut date,
  date_fin date,
  objectif text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.ad_stats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.ad_campaigns(id) ON DELETE CASCADE,
  date date NOT NULL DEFAULT CURRENT_DATE,
  impressions integer NOT NULL DEFAULT 0,
  clics integer NOT NULL DEFAULT 0,
  cout integer NOT NULL DEFAULT 0,      -- en centimes
  conversions integer NOT NULL DEFAULT 0,
  UNIQUE (campaign_id, date)
);
CREATE INDEX IF NOT EXISTS idx_ad_stats_campaign ON public.ad_stats(campaign_id, date);

-- Sites des clients et leurs statistiques
CREATE TABLE IF NOT EXISTS public.client_sites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  nom text NOT NULL,
  url text NOT NULL,
  cms text,                             -- WordPress, Shopify, sur-mesure…
  hebergeur text,
  statut text NOT NULL DEFAULT 'en_ligne' CHECK (statut IN ('en_creation', 'en_ligne', 'maintenance', 'hors_ligne')),
  date_mise_en_ligne date,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_client_sites_client ON public.client_sites(client_id);

CREATE TABLE IF NOT EXISTS public.client_site_stats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id uuid NOT NULL REFERENCES public.client_sites(id) ON DELETE CASCADE,
  date date NOT NULL DEFAULT CURRENT_DATE,
  visiteurs integer,
  pages_vues integer,
  leads integer,
  score_mobile integer,
  score_desktop integer,
  notes text,
  UNIQUE (site_id, date)
);
CREATE INDEX IF NOT EXISTS idx_client_site_stats_site ON public.client_site_stats(site_id, date);

-- Origine des prospects (inbound / outbound) sur les contacts existants
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS origine text NOT NULL DEFAULT 'outbound' CHECK (origine IN ('outbound', 'inbound'));
ALTER TABLE public.contacts ADD COLUMN IF NOT EXISTS canal text;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['own_visibility_checks', 'ad_campaigns', 'ad_stats', 'client_sites', 'client_site_stats'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS "wfy_admin_all" ON public.%I', t);
    EXECUTE format('CREATE POLICY "wfy_admin_all" ON public.%I FOR ALL TO authenticated USING (public.is_wfy_admin()) WITH CHECK (public.is_wfy_admin())', t);
  END LOOP;
END $$;
