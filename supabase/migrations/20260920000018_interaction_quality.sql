/*
  # Qualité d'un échange (1 = très mécontent … 5 = très content)

  Permet de noter en un clic la qualité d'une interaction avec un contact.
*/
ALTER TABLE public.interactions ADD COLUMN IF NOT EXISTS qualite smallint;
ALTER TABLE public.interactions DROP CONSTRAINT IF EXISTS interactions_qualite_check;
ALTER TABLE public.interactions ADD CONSTRAINT interactions_qualite_check CHECK (qualite IS NULL OR qualite BETWEEN 1 AND 5);
