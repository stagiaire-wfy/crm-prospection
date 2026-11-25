/*
  # Entretiens : enregistrement audio, transcription et résumé IA

  - interview_recordings : un segment audio (≈ 2 min) et son texte retranscrit.
  - interviews.transcript : transcription corrigée à la main (sinon on assemble les segments).
  - interviews.resume_ia : résumé réorganisé par l'IA, modifiable.
  - Bucket privé `interview-audio`, rangé par marque : <brand_id>/<interview_id>/<fichier>.
  Réservé aux admins, séparé par marque.
*/

ALTER TABLE public.interviews ADD COLUMN IF NOT EXISTS transcript text;
ALTER TABLE public.interviews ADD COLUMN IF NOT EXISTS resume_ia text;

CREATE TABLE IF NOT EXISTS public.interview_recordings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL DEFAULT public.current_brand_id() REFERENCES public.brands(id),
  interview_id uuid NOT NULL REFERENCES public.interviews(id) ON DELETE CASCADE,
  ordre integer NOT NULL DEFAULT 0,
  storage_path text NOT NULL,
  duree_secondes integer NOT NULL DEFAULT 0,
  transcript text,
  consentement_le timestamptz NOT NULL DEFAULT now(),
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_interview_recordings_interview ON public.interview_recordings (interview_id, ordre);
CREATE INDEX IF NOT EXISTS idx_interview_recordings_brand ON public.interview_recordings (brand_id);

ALTER TABLE public.interview_recordings ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.interview_recordings TO authenticated;
DROP POLICY IF EXISTS "wfy_admin_all" ON public.interview_recordings;
CREATE POLICY "wfy_admin_all" ON public.interview_recordings FOR ALL TO authenticated
  USING (public.is_wfy_admin() AND brand_id = public.current_brand_id())
  WITH CHECK (public.is_wfy_admin() AND brand_id = public.current_brand_id());

INSERT INTO storage.buckets (id, name, public)
VALUES ('interview-audio', 'interview-audio', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "wfy_admin_interview_audio" ON storage.objects;
CREATE POLICY "wfy_admin_interview_audio" ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'interview-audio' AND public.is_wfy_admin() AND (storage.foldername(name))[1] = public.current_brand_id()::text)
  WITH CHECK (bucket_id = 'interview-audio' AND public.is_wfy_admin() AND (storage.foldername(name))[1] = public.current_brand_id()::text);
