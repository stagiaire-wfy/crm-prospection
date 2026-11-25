/*
  # Séparation par marque (WebFitYou / Epiderme AI) des données de gestion

  Les clients, devis, contrats, factures, abonnements, accès, SEO, réseaux, calendrier,
  rapports, entretiens, publicité et automatisations appartiennent chacun à UNE marque.
  - `brand_id` est rempli automatiquement avec la marque active de l'utilisateur.
  - Les données existantes sont rattachées à WebFitYou.
  - Les politiques ne laissent voir que les lignes de la marque active (admins uniquement).
*/

DO $$
DECLARE
  t text;
  tables text[] := ARRAY[
    'clients','produits','company_settings','cahiers_des_charges','client_todos','client_credentials',
    'client_files','devis','devis_lignes','factures','factures_lignes','abonnements','contrats','rappels',
    'seo_metrics','seo_reports','social_metrics','editorial_calendar_items','echanges',
    'email_templates','email_campaigns','email_campaign_recipients','email_logs',
    'own_visibility_checks','ad_campaigns','ad_stats','client_sites','client_site_stats',
    'blog_drafts','automation_workflows','blog_topics','client_reports','client_report_events',
    'interviews','interview_questions'
  ];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    IF to_regclass('public.' || t) IS NULL THEN
      CONTINUE;
    END IF;
    -- Les lignes existantes prennent la valeur par défaut (WebFitYou, hors session) ; les nouvelles, la marque active.
    EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS brand_id uuid NOT NULL DEFAULT public.current_brand_id() REFERENCES public.brands(id)', t);
    EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON public.%I (brand_id)', 'idx_' || t || '_brand', t);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS "wfy_admin_all" ON public.%I', t);
    EXECUTE format(
      'CREATE POLICY "wfy_admin_all" ON public.%I FOR ALL TO authenticated USING (public.is_wfy_admin() AND brand_id = public.current_brand_id()) WITH CHECK (public.is_wfy_admin() AND brand_id = public.current_brand_id())',
      t
    );
  END LOOP;
END $$;

-- Les numéros de devis / factures / contrats ne doivent être uniques qu'à l'intérieur d'une marque.
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT c.conrelid::regclass AS tbl, c.conname
    FROM pg_constraint c
    WHERE c.contype = 'u'
      AND c.conrelid IN ('public.devis'::regclass, 'public.factures'::regclass)
      AND (SELECT array_agg(a.attname::text) FROM pg_attribute a WHERE a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)) = ARRAY['numero']
  LOOP
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', r.tbl, r.conname);
  END LOOP;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS devis_brand_numero_key ON public.devis (brand_id, numero);
CREATE UNIQUE INDEX IF NOT EXISTS factures_brand_numero_key ON public.factures (brand_id, numero);

-- Chaque marque a sa propre fiche société (l'écran Société & facturation lit une seule ligne).
INSERT INTO public.company_settings (company_name, brand_id)
SELECT b.name, b.id
FROM public.brands b
WHERE NOT EXISTS (SELECT 1 FROM public.company_settings s WHERE s.brand_id = b.id);
