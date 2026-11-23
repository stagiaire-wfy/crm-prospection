-- Catégories de classement pour les contenus commerciaux, sans modifier leur contenu.
ALTER TABLE public.templates
  ADD COLUMN IF NOT EXISTS categorie text NOT NULL DEFAULT '';

ALTER TABLE public.scripts_phoning
  ADD COLUMN IF NOT EXISTS categorie text NOT NULL DEFAULT '';

ALTER TABLE public.email_sequences
  ADD COLUMN IF NOT EXISTS categorie text NOT NULL DEFAULT '';

-- Classe les contenus historiques lorsque le prénom figure déjà dans leur titre.
UPDATE public.templates
SET categorie = CASE
  WHEN lower(titre) LIKE '%jordan%' THEN 'Jordan'
  WHEN lower(titre) LIKE '%julien%' THEN 'Julien'
  WHEN lower(titre) LIKE '%yoann%' THEN 'Yoann'
  ELSE categorie
END
WHERE categorie = '';

UPDATE public.scripts_phoning
SET categorie = CASE
  WHEN lower(titre) LIKE '%jordan%' THEN 'Jordan'
  WHEN lower(titre) LIKE '%julien%' THEN 'Julien'
  WHEN lower(titre) LIKE '%yoann%' THEN 'Yoann'
  ELSE categorie
END
WHERE categorie = '';

UPDATE public.email_sequences
SET categorie = CASE
  WHEN lower(titre) LIKE '%jordan%' THEN 'Jordan'
  WHEN lower(titre) LIKE '%julien%' THEN 'Julien'
  WHEN lower(titre) LIKE '%yoann%' THEN 'Yoann'
  ELSE categorie
END
WHERE categorie = '';

CREATE INDEX IF NOT EXISTS idx_templates_brand_category
  ON public.templates(brand_id, categorie);
CREATE INDEX IF NOT EXISTS idx_scripts_phoning_brand_category
  ON public.scripts_phoning(brand_id, categorie);
CREATE INDEX IF NOT EXISTS idx_email_sequences_brand_category
  ON public.email_sequences(brand_id, categorie);

