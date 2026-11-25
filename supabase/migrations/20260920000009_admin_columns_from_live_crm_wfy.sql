/*
  # Colonnes présentes dans la base réelle de Crm-wfy mais absentes de ses migrations

  Nécessaires pour copier les données existantes sans perte (détail des lignes de
  devis/factures, assignation des tâches, métriques SEO détaillées).
*/

ALTER TABLE public.client_todos ADD COLUMN IF NOT EXISTS assigned_to_user_id uuid REFERENCES public.users_internal(id);

ALTER TABLE public.seo_metrics ADD COLUMN IF NOT EXISTS pages_non_indexees integer;
ALTER TABLE public.seo_metrics ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();
ALTER TABLE public.seo_metrics ADD COLUMN IF NOT EXISTS backlinks_internes integer DEFAULT 0;
ALTER TABLE public.seo_metrics ADD COLUMN IF NOT EXISTS backlinks_externes integer DEFAULT 0;

ALTER TABLE public.devis ADD COLUMN IF NOT EXISTS objet text;
ALTER TABLE public.devis ADD COLUMN IF NOT EXISTS lignes jsonb;
ALTER TABLE public.devis ADD COLUMN IF NOT EXISTS notes text;
ALTER TABLE public.devis ADD COLUMN IF NOT EXISTS conditions text;

ALTER TABLE public.factures ADD COLUMN IF NOT EXISTS objet text;
ALTER TABLE public.factures ADD COLUMN IF NOT EXISTS lignes jsonb;
ALTER TABLE public.factures ADD COLUMN IF NOT EXISTS notes text;
ALTER TABLE public.factures ADD COLUMN IF NOT EXISTS conditions text;
