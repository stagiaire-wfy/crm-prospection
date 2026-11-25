/*
  # Calendrier éditorial et réseaux sociaux : usage interne (WebFitYou) et clients

  - client_id devient optionnel : une ligne sans client appartient à WebFitYou.
  - Plus de réseaux, de formats et de statuts de production.
  - Champs utiles à la stratégie : objectif, pilier de contenu, lien de publication.
  - Statistiques d'audience sur les réseaux sociaux (abonnés, impressions, engagements, clics).
*/

ALTER TYPE public.social_network ADD VALUE IF NOT EXISTS 'tiktok';
ALTER TYPE public.social_network ADD VALUE IF NOT EXISTS 'youtube';
ALTER TYPE public.social_network ADD VALUE IF NOT EXISTS 'x';
ALTER TYPE public.social_network ADD VALUE IF NOT EXISTS 'pinterest';
ALTER TYPE public.social_network ADD VALUE IF NOT EXISTS 'blog';
ALTER TYPE public.social_network ADD VALUE IF NOT EXISTS 'newsletter';

ALTER TYPE public.content_type ADD VALUE IF NOT EXISTS 'story';
ALTER TYPE public.content_type ADD VALUE IF NOT EXISTS 'video';
ALTER TYPE public.content_type ADD VALUE IF NOT EXISTS 'newsletter';

ALTER TYPE public.editorial_status ADD VALUE IF NOT EXISTS 'idee';
ALTER TYPE public.editorial_status ADD VALUE IF NOT EXISTS 'a_valider';

ALTER TABLE public.editorial_calendar_items ALTER COLUMN client_id DROP NOT NULL;
ALTER TABLE public.editorial_calendar_items ADD COLUMN IF NOT EXISTS objectif text;
ALTER TABLE public.editorial_calendar_items ADD COLUMN IF NOT EXISTS pilier text;
ALTER TABLE public.editorial_calendar_items ADD COLUMN IF NOT EXISTS lien_publication text;

ALTER TABLE public.social_metrics ALTER COLUMN client_id DROP NOT NULL;
ALTER TABLE public.social_metrics ADD COLUMN IF NOT EXISTS abonnes integer;
ALTER TABLE public.social_metrics ADD COLUMN IF NOT EXISTS impressions integer;
ALTER TABLE public.social_metrics ADD COLUMN IF NOT EXISTS engagements integer;
ALTER TABLE public.social_metrics ADD COLUMN IF NOT EXISTS clics integer;
