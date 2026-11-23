-- Rend la reecriture IA des sequences observable dans le journal administratif.
ALTER TABLE public.email_sequence_attempts
  ADD COLUMN IF NOT EXISTS original_subject text,
  ADD COLUMN IF NOT EXISTS ai_rewritten boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS ai_model text;

CREATE INDEX IF NOT EXISTS idx_sequence_attempts_ai_rewritten
  ON public.email_sequence_attempts(brand_id, ai_rewritten, started_at DESC);
