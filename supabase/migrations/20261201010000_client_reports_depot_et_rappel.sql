/*
  # Rapports clients déposés et rappel mensuel

  - Un rapport est un fichier déposé : PDF, page HTML (vue en ligne) et/ou lien.
  - Le 15 de chaque mois, une tâche « rapport à faire » est créée pour chaque client actif.
  - Déposer le rapport d'un client termine sa tâche du mois.
*/

ALTER TABLE public.client_reports
  ADD COLUMN IF NOT EXISTS html_path text,
  ADD COLUMN IF NOT EXISTS url text,
  ALTER COLUMN pdf_path DROP NOT NULL;
ALTER TABLE public.client_reports DROP CONSTRAINT IF EXISTS client_reports_contenu_check;
ALTER TABLE public.client_reports ADD CONSTRAINT client_reports_contenu_check
  CHECK (num_nonnulls(pdf_path, html_path, url) >= 1 AND (url IS NULL OR url ~* '^https://'));

ALTER TABLE public.taches ADD COLUMN IF NOT EXISTS source_key text;
-- Une seule tâche par client et par mois, même si la création est relancée.
CREATE UNIQUE INDEX IF NOT EXISTS taches_source_key_unique ON public.taches(source_key) WHERE source_key IS NOT NULL;

CREATE OR REPLACE FUNCTION public.create_monthly_report_tasks(p_date date DEFAULT current_date)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  mois text := (ARRAY['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'])[extract(month FROM p_date)::int]
    || ' ' || extract(year FROM p_date)::int;
  total integer;
BEGIN
  INSERT INTO public.taches (titre, description, date_echeance, statut, assigned_to, created_by, brand_id, source_key)
  SELECT
    'Rapport mensuel à faire : ' || coalesce(nullif(trim(c.entreprise), ''), trim(c.prenom || ' ' || c.nom)),
    'Préparer le rapport de ' || mois || ' puis le déposer dans la fiche client, onglet Rapports.',
    ((date_trunc('month', p_date)::date + 14) + time '09:00') AT TIME ZONE 'Europe/Paris',
    'En attente', responsable.id, responsable.id, c.brand_id,
    'rapport:' || c.id || ':' || to_char(p_date, 'YYYY-MM')
  FROM public.clients c
  CROSS JOIN LATERAL (
    SELECT p.id FROM public.profiles p
    JOIN public.profile_brands pb ON pb.profile_id = p.id AND pb.brand_id = c.brand_id
    WHERE p.role = 'admin' AND p.active
    ORDER BY (lower(p.email) = 'contact@webfityou.com') DESC, p.created_at
    LIMIT 1
  ) responsable
  WHERE c.statut = 'client'
  ON CONFLICT (source_key) WHERE source_key IS NOT NULL DO NOTHING;
  GET DIAGNOSTICS total = ROW_COUNT;
  RETURN total;
END;
$$;
REVOKE ALL ON FUNCTION public.create_monthly_report_tasks(date) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.close_report_task()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.taches SET statut = 'Terminé'
  WHERE source_key = 'rapport:' || NEW.client_id || ':' || to_char(now() AT TIME ZONE 'Europe/Paris', 'YYYY-MM')
    AND statut = 'En attente';
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.close_report_task() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS client_reports_close_task ON public.client_reports;
CREATE TRIGGER client_reports_close_task AFTER INSERT ON public.client_reports
  FOR EACH ROW EXECUTE FUNCTION public.close_report_task();

-- Le 15 de chaque mois à 06:00 UTC (7 h ou 8 h à Paris).
SELECT cron.schedule('rapports-mensuels-clients', '0 6 15 * *', 'SELECT public.create_monthly_report_tasks();');
