/*
  # Add PDF columns and email system tables
*/

INSERT INTO storage.buckets (id, name, public)
VALUES ('documents', 'documents', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Users can view their documents" ON storage.objects;
CREATE POLICY "Users can view their documents"
ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'documents');

DROP POLICY IF EXISTS "Users can upload documents" ON storage.objects;
CREATE POLICY "Users can upload documents"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'documents');

DROP POLICY IF EXISTS "Users can delete their documents" ON storage.objects;
CREATE POLICY "Users can delete their documents"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'documents');

CREATE TABLE IF NOT EXISTS email_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nom text NOT NULL,
  sujet text NOT NULL,
  contenu_html text NOT NULL,
  variables_disponibles jsonb DEFAULT '["nom", "prenom", "email", "telephone", "adresse", "ville", "code_postal", "entreprise"]'::jsonb,
  created_by_user_id uuid REFERENCES auth.users(id),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS email_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nom text NOT NULL,
  template_id uuid REFERENCES email_templates(id) ON DELETE SET NULL,
  statut text DEFAULT 'brouillon' CHECK (statut IN ('brouillon', 'en_cours', 'terminee', 'annulee')),
  nombre_destinataires integer DEFAULT 0,
  nombre_envoyes integer DEFAULT 0,
  nombre_erreurs integer DEFAULT 0,
  date_envoi timestamptz,
  created_by_user_id uuid REFERENCES auth.users(id),
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS email_campaign_recipients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid REFERENCES email_campaigns(id) ON DELETE CASCADE,
  client_id uuid REFERENCES clients(id) ON DELETE CASCADE,
  statut text DEFAULT 'en_attente' CHECK (statut IN ('en_attente', 'envoye', 'erreur')),
  date_envoi timestamptz,
  erreur_message text,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE email_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE email_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE email_campaign_recipients ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their templates" ON email_templates;
CREATE POLICY "Users can view their templates" ON email_templates FOR SELECT TO authenticated USING (created_by_user_id = auth.uid());

DROP POLICY IF EXISTS "Users can create templates" ON email_templates;
CREATE POLICY "Users can create templates" ON email_templates FOR INSERT TO authenticated WITH CHECK (created_by_user_id = auth.uid());

DROP POLICY IF EXISTS "Users can update their templates" ON email_templates;
CREATE POLICY "Users can update their templates" ON email_templates FOR UPDATE TO authenticated USING (created_by_user_id = auth.uid()) WITH CHECK (created_by_user_id = auth.uid());

DROP POLICY IF EXISTS "Users can delete their templates" ON email_templates;
CREATE POLICY "Users can delete their templates" ON email_templates FOR DELETE TO authenticated USING (created_by_user_id = auth.uid());

DROP POLICY IF EXISTS "Users can view their campaigns" ON email_campaigns;
CREATE POLICY "Users can view their campaigns" ON email_campaigns FOR SELECT TO authenticated USING (created_by_user_id = auth.uid());

DROP POLICY IF EXISTS "Users can create campaigns" ON email_campaigns;
CREATE POLICY "Users can create campaigns" ON email_campaigns FOR INSERT TO authenticated WITH CHECK (created_by_user_id = auth.uid());

DROP POLICY IF EXISTS "Users can update their campaigns" ON email_campaigns;
CREATE POLICY "Users can update their campaigns" ON email_campaigns FOR UPDATE TO authenticated USING (created_by_user_id = auth.uid()) WITH CHECK (created_by_user_id = auth.uid());

DROP POLICY IF EXISTS "Users can delete their campaigns" ON email_campaigns;
CREATE POLICY "Users can delete their campaigns" ON email_campaigns FOR DELETE TO authenticated USING (created_by_user_id = auth.uid());

DROP POLICY IF EXISTS "Users can view campaign recipients" ON email_campaign_recipients;
CREATE POLICY "Users can view campaign recipients" ON email_campaign_recipients FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM email_campaigns WHERE email_campaigns.id = email_campaign_recipients.campaign_id AND email_campaigns.created_by_user_id = auth.uid()));

DROP POLICY IF EXISTS "Users can create campaign recipients" ON email_campaign_recipients;
CREATE POLICY "Users can create campaign recipients" ON email_campaign_recipients FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM email_campaigns WHERE email_campaigns.id = email_campaign_recipients.campaign_id AND email_campaigns.created_by_user_id = auth.uid()));
