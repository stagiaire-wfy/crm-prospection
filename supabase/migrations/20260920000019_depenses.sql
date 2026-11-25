/*
  # Dépenses de l'entreprise (par marque)

  Chaque marque suit ses propres dépenses : outils (Netlify, Supabase…), intelligence
  artificielle, publicité, prestataires… avec une fréquence (mensuel, trimestriel,
  annuel ou ponctuel) pour estimer le coût mensuel et annuel.
*/
CREATE TABLE IF NOT EXISTS public.depenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL DEFAULT public.current_brand_id() REFERENCES public.brands(id),
  libelle text NOT NULL,
  categorie text NOT NULL DEFAULT 'Autre',
  fournisseur text,
  montant numeric(12,2) NOT NULL CHECK (montant >= 0),
  frequence text NOT NULL DEFAULT 'mensuel' CHECK (frequence IN ('mensuel', 'trimestriel', 'annuel', 'ponctuel')),
  date_debut date NOT NULL DEFAULT CURRENT_DATE,
  date_fin date,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_depenses_brand ON public.depenses (brand_id, date_debut);

ALTER TABLE public.depenses ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "wfy_admin_all" ON public.depenses;
CREATE POLICY "wfy_admin_all" ON public.depenses FOR ALL TO authenticated
  USING (public.is_wfy_admin() AND brand_id = public.current_brand_id())
  WITH CHECK (public.is_wfy_admin() AND brand_id = public.current_brand_id());
