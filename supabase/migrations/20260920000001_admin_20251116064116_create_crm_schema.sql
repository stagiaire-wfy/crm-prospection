/*
  # Schéma complet CRM WebFitYou
*/

DO $$ BEGIN
  CREATE TYPE user_role AS ENUM ('admin', 'assistant');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE client_status AS ENUM ('prospect', 'en_negociation', 'client', 'resilie');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE file_type AS ENUM ('autre', 'devis_non_signe', 'devis_signe', 'contrat', 'specs', 'cahier_charges');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE product_type AS ENUM ('setup', 'abonnement');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE todo_status AS ENUM ('a_faire', 'en_cours', 'termine');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE devis_status AS ENUM ('brouillon', 'envoye', 'accepte', 'refuse', 'expire');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE facture_status AS ENUM ('brouillon', 'envoyee', 'payee', 'en_retard', 'annulee');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE abonnement_status AS ENUM ('actif', 'suspendu', 'resilie');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE seo_source AS ENUM ('manuel', 'gsc', 'ga4', 'autre');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE social_network AS ENUM ('instagram', 'facebook', 'linkedin', 'autre');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE social_source AS ENUM ('manuel', 'api');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE content_type AS ENUM ('article_blog', 'post_reseau', 'reel', 'carrousel', 'autre');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE editorial_status AS ENUM ('planifie', 'en_redaction', 'publie');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE email_type AS ENUM ('devis', 'facture', 'relance', 'rapport_seo', 'autre');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE email_status AS ENUM ('envoye', 'erreur');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS users_internal (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text UNIQUE NOT NULL,
  role user_role NOT NULL DEFAULT 'assistant',
  prenom text,
  nom text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE users_internal ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view all internal users" ON users_internal;
CREATE POLICY "Users can view all internal users"
  ON users_internal FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Only admins can insert internal users" ON users_internal;
CREATE POLICY "Only admins can insert internal users"
  ON users_internal FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM users_internal WHERE users_internal.id = auth.uid() AND users_internal.role = 'admin'));

DROP POLICY IF EXISTS "Only admins can update internal users" ON users_internal;
CREATE POLICY "Only admins can update internal users"
  ON users_internal FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM users_internal WHERE users_internal.id = auth.uid() AND users_internal.role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM users_internal WHERE users_internal.id = auth.uid() AND users_internal.role = 'admin'));

CREATE TABLE IF NOT EXISTS clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  prenom text NOT NULL,
  nom text NOT NULL,
  entreprise text,
  adresse text,
  code_postal text,
  ville text,
  pays text DEFAULT 'France',
  email text NOT NULL,
  telephone text,
  siret text,
  url_site text,
  statut client_status NOT NULL DEFAULT 'prospect',
  notes_internes text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE clients ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can view clients" ON clients;
CREATE POLICY "Authenticated users can view clients" ON clients FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Authenticated users can insert clients" ON clients;
CREATE POLICY "Authenticated users can insert clients" ON clients FOR INSERT TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Authenticated users can update clients" ON clients;
CREATE POLICY "Authenticated users can update clients" ON clients FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Only admins can delete clients" ON clients;
CREATE POLICY "Only admins can delete clients" ON clients FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM users_internal WHERE users_internal.id = auth.uid() AND users_internal.role = 'admin'));

CREATE TABLE IF NOT EXISTS client_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  type file_type NOT NULL DEFAULT 'autre',
  file_name text NOT NULL,
  file_url text NOT NULL,
  file_size integer,
  uploaded_by_user_id uuid REFERENCES users_internal(id),
  uploaded_at timestamptz DEFAULT now()
);

ALTER TABLE client_files ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can view client files" ON client_files;
CREATE POLICY "Authenticated users can view client files" ON client_files FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Authenticated users can insert client files" ON client_files;
CREATE POLICY "Authenticated users can insert client files" ON client_files FOR INSERT TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Only admins can delete client files" ON client_files;
CREATE POLICY "Only admins can delete client files" ON client_files FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM users_internal WHERE users_internal.id = auth.uid() AND users_internal.role = 'admin'));

CREATE TABLE IF NOT EXISTS cahiers_des_charges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  titre text NOT NULL,
  contenu text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE cahiers_des_charges ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can view cahiers" ON cahiers_des_charges;
CREATE POLICY "Authenticated users can view cahiers" ON cahiers_des_charges FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Authenticated users can manage cahiers" ON cahiers_des_charges;
CREATE POLICY "Authenticated users can manage cahiers" ON cahiers_des_charges FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE TABLE IF NOT EXISTS client_todos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  titre text NOT NULL,
  description text,
  statut todo_status NOT NULL DEFAULT 'a_faire',
  created_by_user_id uuid REFERENCES users_internal(id),
  created_at timestamptz DEFAULT now(),
  completed_at timestamptz,
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE client_todos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can manage todos" ON client_todos;
CREATE POLICY "Authenticated users can manage todos" ON client_todos FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE TABLE IF NOT EXISTS produits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nom text NOT NULL,
  type product_type NOT NULL,
  prix_ht integer NOT NULL DEFAULT 0,
  description text,
  actif boolean DEFAULT true,
  plan_code text,
  tva_pourcent numeric(5,2) DEFAULT 20.00,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE produits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can view products" ON produits;
CREATE POLICY "Authenticated users can view products" ON produits FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Only admins can manage products" ON produits;
CREATE POLICY "Only admins can manage products" ON produits FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM users_internal WHERE users_internal.id = auth.uid() AND users_internal.role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM users_internal WHERE users_internal.id = auth.uid() AND users_internal.role = 'admin'));

CREATE TABLE IF NOT EXISTS devis (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  numero text UNIQUE NOT NULL,
  date_emission date NOT NULL DEFAULT CURRENT_DATE,
  date_validite date,
  statut devis_status NOT NULL DEFAULT 'brouillon',
  total_ht integer NOT NULL DEFAULT 0,
  tva_pourcent numeric(5,2) DEFAULT 20.00,
  total_ttc integer NOT NULL DEFAULT 0,
  pdf_url text,
  pdf_path text,
  signed_file_url text,
  created_by_user_id uuid REFERENCES users_internal(id),
  accepted_at timestamptz,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE devis ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can view devis" ON devis;
CREATE POLICY "Authenticated users can view devis" ON devis FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Authenticated users can manage devis" ON devis;
CREATE POLICY "Authenticated users can manage devis" ON devis FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE TABLE IF NOT EXISTS devis_lignes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  devis_id uuid NOT NULL REFERENCES devis(id) ON DELETE CASCADE,
  produit_id uuid REFERENCES produits(id),
  description text NOT NULL,
  quantite numeric(10,2) NOT NULL DEFAULT 1,
  prix_unitaire_ht integer NOT NULL DEFAULT 0,
  montant_ht integer NOT NULL DEFAULT 0,
  ordre integer DEFAULT 0
);

ALTER TABLE devis_lignes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can manage devis lines" ON devis_lignes;
CREATE POLICY "Authenticated users can manage devis lines" ON devis_lignes FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE TABLE IF NOT EXISTS factures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  numero text UNIQUE NOT NULL,
  date_emission date NOT NULL DEFAULT CURRENT_DATE,
  date_echeance date NOT NULL,
  statut facture_status NOT NULL DEFAULT 'brouillon',
  total_ht integer NOT NULL DEFAULT 0,
  tva_pourcent numeric(5,2) DEFAULT 20.00,
  total_ttc integer NOT NULL DEFAULT 0,
  pdf_url text,
  pdf_path text,
  related_devis_id uuid REFERENCES devis(id),
  stripe_invoice_id text,
  created_by_user_id uuid REFERENCES users_internal(id),
  paid_at timestamptz,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE factures ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can view factures" ON factures;
CREATE POLICY "Authenticated users can view factures" ON factures FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Authenticated users can manage factures" ON factures;
CREATE POLICY "Authenticated users can manage factures" ON factures FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE TABLE IF NOT EXISTS factures_lignes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  facture_id uuid NOT NULL REFERENCES factures(id) ON DELETE CASCADE,
  produit_id uuid REFERENCES produits(id),
  description text NOT NULL,
  quantite numeric(10,2) NOT NULL DEFAULT 1,
  prix_unitaire_ht integer NOT NULL DEFAULT 0,
  montant_ht integer NOT NULL DEFAULT 0,
  ordre integer DEFAULT 0
);

ALTER TABLE factures_lignes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can manage facture lines" ON factures_lignes;
CREATE POLICY "Authenticated users can manage facture lines" ON factures_lignes FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE TABLE IF NOT EXISTS abonnements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  produit_id uuid NOT NULL REFERENCES produits(id),
  montant_ht integer NOT NULL,
  date_debut date NOT NULL,
  date_fin date,
  statut abonnement_status NOT NULL DEFAULT 'actif',
  stripe_subscription_id text,
  notes text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE abonnements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can view abonnements" ON abonnements;
CREATE POLICY "Authenticated users can view abonnements" ON abonnements FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Authenticated users can manage abonnements" ON abonnements;
CREATE POLICY "Authenticated users can manage abonnements" ON abonnements FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE TABLE IF NOT EXISTS seo_metrics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  date date NOT NULL,
  source seo_source NOT NULL DEFAULT 'manuel',
  trafic_organique integer DEFAULT 0,
  impressions integer DEFAULT 0,
  clics integer DEFAULT 0,
  position_moyenne numeric(10,2),
  pages_indexees integer,
  backlinks integer,
  notes text,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE seo_metrics ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can manage seo metrics" ON seo_metrics;
CREATE POLICY "Authenticated users can manage seo metrics" ON seo_metrics FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE TABLE IF NOT EXISTS seo_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  periode_debut date NOT NULL,
  periode_fin date NOT NULL,
  generated_pdf_url text,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE seo_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can manage seo reports" ON seo_reports;
CREATE POLICY "Authenticated users can manage seo reports" ON seo_reports FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE TABLE IF NOT EXISTS social_metrics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  date date NOT NULL,
  reseau social_network NOT NULL,
  nombre_posts integer DEFAULT 0,
  nombre_visuels_fournis integer DEFAULT 0,
  nombre_articles_blog_publies integer DEFAULT 0,
  notes text,
  source social_source NOT NULL DEFAULT 'manuel',
  created_at timestamptz DEFAULT now()
);

ALTER TABLE social_metrics ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can manage social metrics" ON social_metrics;
CREATE POLICY "Authenticated users can manage social metrics" ON social_metrics FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE TABLE IF NOT EXISTS editorial_calendar_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  date_publication_prevue date NOT NULL,
  reseau social_network NOT NULL,
  type_contenu content_type NOT NULL,
  titre_idee text NOT NULL,
  contenu_bref text,
  statut editorial_status NOT NULL DEFAULT 'planifie',
  published_at timestamptz,
  generated_by_ai boolean DEFAULT false,
  notes text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE editorial_calendar_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can manage editorial calendar" ON editorial_calendar_items;
CREATE POLICY "Authenticated users can manage editorial calendar" ON editorial_calendar_items FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE TABLE IF NOT EXISTS email_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid REFERENCES clients(id) ON DELETE SET NULL,
  type email_type NOT NULL,
  subject text NOT NULL,
  to_email text NOT NULL,
  status email_status NOT NULL,
  error_message text,
  related_devis_id uuid REFERENCES devis(id),
  related_facture_id uuid REFERENCES factures(id),
  related_report_id uuid REFERENCES seo_reports(id),
  sent_at timestamptz DEFAULT now()
);

ALTER TABLE email_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can view email logs" ON email_logs;
CREATE POLICY "Authenticated users can view email logs" ON email_logs FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Authenticated users can insert email logs" ON email_logs;
CREATE POLICY "Authenticated users can insert email logs" ON email_logs FOR INSERT TO authenticated WITH CHECK (true);

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_users_internal_updated_at ON users_internal;
CREATE TRIGGER update_users_internal_updated_at BEFORE UPDATE ON users_internal FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_clients_updated_at ON clients;
CREATE TRIGGER update_clients_updated_at BEFORE UPDATE ON clients FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_cahiers_updated_at ON cahiers_des_charges;
CREATE TRIGGER update_cahiers_updated_at BEFORE UPDATE ON cahiers_des_charges FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_todos_updated_at ON client_todos;
CREATE TRIGGER update_todos_updated_at BEFORE UPDATE ON client_todos FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_produits_updated_at ON produits;
CREATE TRIGGER update_produits_updated_at BEFORE UPDATE ON produits FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_devis_updated_at ON devis;
CREATE TRIGGER update_devis_updated_at BEFORE UPDATE ON devis FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_factures_updated_at ON factures;
CREATE TRIGGER update_factures_updated_at BEFORE UPDATE ON factures FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_abonnements_updated_at ON abonnements;
CREATE TRIGGER update_abonnements_updated_at BEFORE UPDATE ON abonnements FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_editorial_updated_at ON editorial_calendar_items;
CREATE TRIGGER update_editorial_updated_at BEFORE UPDATE ON editorial_calendar_items FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE FUNCTION generate_devis_numero()
RETURNS TRIGGER AS $$
DECLARE next_num integer; year_str text;
BEGIN
  IF NEW.numero IS NULL OR NEW.numero = '' THEN
    year_str := to_char(CURRENT_DATE, 'YYYY');
    SELECT COALESCE(MAX(CAST(SUBSTRING(numero FROM 'DEV-' || year_str || '-(\d+)') AS integer)), 0) + 1 INTO next_num FROM devis WHERE numero LIKE 'DEV-' || year_str || '-%';
    NEW.numero := 'DEV-' || year_str || '-' || LPAD(next_num::text, 4, '0');
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_devis_numero ON devis;
CREATE TRIGGER set_devis_numero BEFORE INSERT ON devis FOR EACH ROW EXECUTE FUNCTION generate_devis_numero();

CREATE OR REPLACE FUNCTION generate_facture_numero()
RETURNS TRIGGER AS $$
DECLARE next_num integer; year_str text;
BEGIN
  IF NEW.numero IS NULL OR NEW.numero = '' THEN
    year_str := to_char(CURRENT_DATE, 'YYYY');
    SELECT COALESCE(MAX(CAST(SUBSTRING(numero FROM 'FAC-' || year_str || '-(\d+)') AS integer)), 0) + 1 INTO next_num FROM factures WHERE numero LIKE 'FAC-' || year_str || '-%';
    NEW.numero := 'FAC-' || year_str || '-' || LPAD(next_num::text, 4, '0');
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_facture_numero ON factures;
CREATE TRIGGER set_facture_numero BEFORE INSERT ON factures FOR EACH ROW EXECUTE FUNCTION generate_facture_numero();

CREATE INDEX IF NOT EXISTS idx_clients_statut ON clients(statut);
CREATE INDEX IF NOT EXISTS idx_clients_email ON clients(email);
CREATE INDEX IF NOT EXISTS idx_client_files_client_id ON client_files(client_id);
CREATE INDEX IF NOT EXISTS idx_cahiers_client_id ON cahiers_des_charges(client_id);
CREATE INDEX IF NOT EXISTS idx_todos_client_id ON client_todos(client_id);
CREATE INDEX IF NOT EXISTS idx_todos_statut ON client_todos(statut);
CREATE INDEX IF NOT EXISTS idx_devis_client_id ON devis(client_id);
CREATE INDEX IF NOT EXISTS idx_devis_statut ON devis(statut);
CREATE INDEX IF NOT EXISTS idx_factures_client_id ON factures(client_id);
CREATE INDEX IF NOT EXISTS idx_factures_statut ON factures(statut);
CREATE INDEX IF NOT EXISTS idx_factures_date_echeance ON factures(date_echeance);
CREATE INDEX IF NOT EXISTS idx_abonnements_client_id ON abonnements(client_id);
CREATE INDEX IF NOT EXISTS idx_abonnements_statut ON abonnements(statut);
CREATE INDEX IF NOT EXISTS idx_seo_metrics_client_id ON seo_metrics(client_id);
CREATE INDEX IF NOT EXISTS idx_seo_metrics_date ON seo_metrics(date);
CREATE INDEX IF NOT EXISTS idx_social_metrics_client_id ON social_metrics(client_id);
CREATE INDEX IF NOT EXISTS idx_editorial_client_id ON editorial_calendar_items(client_id);
CREATE INDEX IF NOT EXISTS idx_editorial_date ON editorial_calendar_items(date_publication_prevue);
CREATE INDEX IF NOT EXISTS idx_email_logs_client_id ON email_logs(client_id);

INSERT INTO produits (nom, type, prix_ht, description, plan_code) VALUES
  ('Création site web vitrine', 'setup', 150000, 'Création d''un site web vitrine professionnel', 'SITE_VITRINE'),
  ('Forfait SEO Starter', 'abonnement', 4900, 'Forfait mensuel SEO à 49€/mois', 'SEO_STARTER'),
  ('Forfait SEO Pro', 'abonnement', 9900, 'Forfait mensuel SEO à 99€/mois', 'SEO_PRO'),
  ('Forfait SEO Premium', 'abonnement', 24900, 'Forfait mensuel SEO à 249€/mois', 'SEO_PREMIUM')
ON CONFLICT DO NOTHING;
