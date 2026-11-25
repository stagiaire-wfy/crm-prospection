/*
  # Automatisation : génération d'articles de blog et registre des workflows n8n

  - blog_drafts : brouillons générés par le workflow n8n, relus puis validés dans le CRM.
  - automation_workflows : registre des workflows n8n suivis depuis le CRM.
  Réservé aux admins (public.is_wfy_admin()).
*/

CREATE TABLE IF NOT EXISTS public.blog_drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sujet text NOT NULL,
  mots_cles text,
  categorie text,
  ton text,
  longueur text NOT NULL DEFAULT 'standard' CHECK (longueur IN ('standard', 'long')),
  statut text NOT NULL DEFAULT 'en_cours' CHECK (statut IN ('en_cours', 'a_relire', 'valide', 'publie', 'erreur')),
  article jsonb,
  erreur text,
  topic_id uuid,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_blog_drafts_statut ON public.blog_drafts(statut, created_at DESC);

CREATE TABLE IF NOT EXISTS public.automation_workflows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL,
  nom text NOT NULL,
  description text,
  categorie text NOT NULL DEFAULT 'autre',     -- blog, social, prospection, autre
  declenchement text NOT NULL DEFAULT 'manuel', -- manuel, planifie, webhook
  n8n_workflow_id text,
  workflow_json jsonb,                          -- fichier d'export n8n déposé dans le CRM
  actif boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Plan éditorial : le tableur des sujets à rédiger
CREATE TABLE IF NOT EXISTS public.blog_topics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ordre integer NOT NULL DEFAULT 0,
  titre text NOT NULL,
  theme text,
  mots_cles text,
  etat text NOT NULL DEFAULT 'a_rediger' CHECK (etat IN ('a_rediger', 'en_cours', 'fait')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_blog_topics_etat ON public.blog_topics(etat, ordre);

INSERT INTO public.automation_workflows (code, nom, description, categorie, declenchement, n8n_workflow_id, actif) VALUES
  ('blog-generate', 'Génération d''article de blog', 'Rédige un article SEO/GEO à partir d''un sujet saisi dans le CRM, puis le renvoie pour relecture. Ne publie rien.', 'blog', 'webhook', 'YgUzbZ40wKd4BPLc', false),
  ('social-publisher', 'Publication sur les réseaux sociaux', 'Publie les contenus de WebFitYou sur les réseaux.', 'social', 'planifie', 'LquROxNNiIMb2F1b', true),
  ('contact-enrich', 'Enrichissement IA des contacts', 'Recherche email, téléphone, LinkedIn et SIREN manquants d''un contact du CRM.', 'prospection', 'webhook', 'uvcoBgGualJQ0tHR', false)
ON CONFLICT (code) DO NOTHING;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['blog_drafts', 'automation_workflows', 'blog_topics'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS "wfy_admin_all" ON public.%I', t);
    EXECUTE format('CREATE POLICY "wfy_admin_all" ON public.%I FOR ALL TO authenticated USING (public.is_wfy_admin()) WITH CHECK (public.is_wfy_admin())', t);
  END LOOP;
END $$;
