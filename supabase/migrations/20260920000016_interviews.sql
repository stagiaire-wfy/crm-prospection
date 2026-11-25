/*
  # Préparation d'entretiens : questions, réponses et synthèse

  - interviews : un entretien (recrutement, découverte client, suivi client, libre).
  - interview_questions : les questions préparées, les réponses notées (ou dictées) et une note par question.
  Réservé aux admins (public.is_wfy_admin()) : ces données sont confidentielles.
*/

CREATE TABLE IF NOT EXISTS public.interviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type text NOT NULL DEFAULT 'libre' CHECK (type IN ('recrutement', 'decouverte', 'suivi', 'libre')),
  titre text NOT NULL,
  personne text,
  contexte text,
  date_prevue timestamptz,
  statut text NOT NULL DEFAULT 'prepare' CHECK (statut IN ('prepare', 'realise', 'archive')),
  note_globale integer CHECK (note_globale BETWEEN 1 AND 5),
  decision text,
  notes_generales text,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_interviews_statut ON public.interviews(statut, date_prevue DESC);

CREATE TABLE IF NOT EXISTS public.interview_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  interview_id uuid NOT NULL REFERENCES public.interviews(id) ON DELETE CASCADE,
  ordre integer NOT NULL DEFAULT 0,
  categorie text NOT NULL DEFAULT 'Général',
  question text NOT NULL,
  actif boolean NOT NULL DEFAULT true,
  reponse text,
  note integer CHECK (note BETWEEN 1 AND 5),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_interview_questions_interview ON public.interview_questions(interview_id, ordre);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['interviews', 'interview_questions'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS "wfy_admin_all" ON public.%I', t);
    EXECUTE format('CREATE POLICY "wfy_admin_all" ON public.%I FOR ALL TO authenticated USING (public.is_wfy_admin()) WITH CHECK (public.is_wfy_admin())', t);
  END LOOP;
END $$;
