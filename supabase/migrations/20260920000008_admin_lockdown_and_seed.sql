/*
  # Gestion administrative WebFitYou : accès réservé aux admins

  Les politiques héritées de l'ancien projet Crm-wfy autorisaient tout utilisateur
  authentifié. Dans la base partagée avec la prospection (stagiaires, contributeurs),
  toutes les tables administratives et le bucket `documents` sont réservés au rôle
  `admin` de `public.profiles`.
*/

CREATE OR REPLACE FUNCTION public.is_wfy_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.role = 'admin' AND p.active = true
  );
$$;

REVOKE ALL ON FUNCTION public.is_wfy_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_wfy_admin() TO authenticated;

DO $$
DECLARE
  t text;
  pol record;
  admin_tables text[] := ARRAY[
    'abonnements','cahiers_des_charges','client_credentials','client_files','client_todos',
    'clients','company_settings','contrats','devis','devis_lignes','echanges',
    'editorial_calendar_items','email_campaign_recipients','email_campaigns','email_logs',
    'email_templates','factures','factures_lignes','produits','rappels','seo_metrics',
    'seo_reports','social_metrics','users_internal'
  ];
BEGIN
  FOREACH t IN ARRAY admin_tables LOOP
    IF to_regclass('public.' || t) IS NULL THEN
      CONTINUE;
    END IF;
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    FOR pol IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = t LOOP
      EXECUTE format('DROP POLICY %I ON public.%I', pol.policyname, t);
    END LOOP;
    EXECUTE format(
      'CREATE POLICY "wfy_admin_all" ON public.%I FOR ALL TO authenticated USING (public.is_wfy_admin()) WITH CHECK (public.is_wfy_admin())',
      t
    );
  END LOOP;
END $$;

-- Bucket `documents` (devis, factures, contrats, fichiers clients) : admins uniquement.
DO $$
DECLARE
  pol record;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND (qual ILIKE '%''documents''%' OR with_check ILIKE '%''documents''%')
  LOOP
    EXECUTE format('DROP POLICY %I ON storage.objects', pol.policyname);
  END LOOP;
END $$;

CREATE POLICY "wfy_admin_documents_all" ON storage.objects
  FOR ALL TO authenticated
  USING (bucket_id = 'documents' AND public.is_wfy_admin())
  WITH CHECK (bucket_id = 'documents' AND public.is_wfy_admin());

-- Les admins de la prospection existent dans users_internal (référencé par les FK historiques).
INSERT INTO public.users_internal (id, email, role)
SELECT p.id, p.email, 'admin'::user_role
FROM public.profiles p
WHERE p.role = 'admin' AND p.active = true
ON CONFLICT (id) DO NOTHING;
