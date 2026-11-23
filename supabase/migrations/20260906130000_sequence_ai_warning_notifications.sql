-- Un echec de reecriture IA n'empeche pas l'envoi, mais genere une alerte admin.
ALTER TABLE public.email_sequence_attempts
  ADD COLUMN IF NOT EXISTS ai_warning text,
  ADD COLUMN IF NOT EXISTS ai_warning_acknowledged_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_sequence_attempts_unread_ai_warning
  ON public.email_sequence_attempts(brand_id, started_at DESC)
  WHERE ai_warning IS NOT NULL AND ai_warning_acknowledged_at IS NULL;

DROP POLICY IF EXISTS "Admins acknowledge sequence AI warnings" ON public.email_sequence_attempts;
CREATE POLICY "Admins acknowledge sequence AI warnings"
  ON public.email_sequence_attempts FOR UPDATE TO authenticated
  USING (public.is_admin() AND brand_id = public.current_brand_id())
  WITH CHECK (public.is_admin() AND brand_id = public.current_brand_id());

GRANT UPDATE(ai_warning_acknowledged_at) ON public.email_sequence_attempts TO authenticated;
