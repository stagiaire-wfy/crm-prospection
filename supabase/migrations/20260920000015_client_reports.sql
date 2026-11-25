/*
  # Rapports clients (PDF) : archivage et traçabilité

  - client_reports : chaque rapport enregistré (période, sections, fichier PDF dans le bucket `documents`, envoi).
  - client_report_events : journal de ce qui arrive au rapport (généré, aperçu, téléchargé, envoyé, erreur d'envoi).
  Réservé aux admins (public.is_wfy_admin()).
*/

CREATE TABLE IF NOT EXISTS public.client_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  titre text NOT NULL,
  periode_debut date NOT NULL,
  periode_fin date NOT NULL,
  sections text[] NOT NULL DEFAULT '{}',
  commentaire text,
  pdf_path text NOT NULL,
  taille integer,
  statut text NOT NULL DEFAULT 'enregistre' CHECK (statut IN ('enregistre', 'envoye')),
  sent_at timestamptz,
  sent_to text,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_client_reports_client ON public.client_reports(client_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.client_report_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id uuid NOT NULL REFERENCES public.client_reports(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('genere', 'apercu', 'telecharge', 'envoye', 'erreur_envoi')),
  detail text,
  user_id uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_client_report_events_report ON public.client_report_events(report_id, created_at DESC);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['client_reports', 'client_report_events'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS "wfy_admin_all" ON public.%I', t);
    EXECUTE format('CREATE POLICY "wfy_admin_all" ON public.%I FOR ALL TO authenticated USING (public.is_wfy_admin()) WITH CHECK (public.is_wfy_admin())', t);
  END LOOP;
END $$;
