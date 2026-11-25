/*
  # Codes & accès clients : identifiant et lien de connexion

  Une entrée = libellé + type + identifiant + valeur (mot de passe / clé / code) + lien + notes.
*/
ALTER TABLE public.client_credentials ADD COLUMN IF NOT EXISTS identifiant text;
ALTER TABLE public.client_credentials ADD COLUMN IF NOT EXISTS url text;
