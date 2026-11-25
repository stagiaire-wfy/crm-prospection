/*
  # Company settings and client credentials tables
*/

CREATE TABLE IF NOT EXISTS company_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_name text DEFAULT 'WebFitYou',
  siret text DEFAULT '',
  address text DEFAULT '',
  postal_code text DEFAULT '',
  city text DEFAULT '',
  phone text DEFAULT '',
  email text DEFAULT 'webfityou@gmail.com',
  currency text DEFAULT 'EUR',
  language text DEFAULT 'fr',
  timezone text DEFAULT 'Europe/Paris',
  date_format text DEFAULT 'DD/MM/YYYY',
  invoice_number_format text DEFAULT 'FAC-{YYYY}-{NNNN}',
  quote_number_format text DEFAULT 'DEV-{YYYY}-{NNNN}',
  default_vat numeric DEFAULT 20,
  payment_delay_days integer DEFAULT 30,
  terms_conditions text DEFAULT '',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE company_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can read company settings" ON company_settings;
CREATE POLICY "Authenticated users can read company settings" ON company_settings FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Authenticated users can update company settings" ON company_settings;
CREATE POLICY "Authenticated users can update company settings" ON company_settings FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Authenticated users can insert company settings" ON company_settings;
CREATE POLICY "Authenticated users can insert company settings" ON company_settings FOR INSERT TO authenticated WITH CHECK (true);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM company_settings LIMIT 1) THEN
    INSERT INTO company_settings (company_name, email, currency) VALUES ('WebFitYou', 'webfityou@gmail.com', 'EUR');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS client_credentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  nom text NOT NULL,
  type text NOT NULL DEFAULT 'autre',
  valeur text NOT NULL,
  notes text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE client_credentials ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can view credentials" ON client_credentials;
CREATE POLICY "Authenticated users can view credentials" ON client_credentials FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Authenticated users can insert credentials" ON client_credentials;
CREATE POLICY "Authenticated users can insert credentials" ON client_credentials FOR INSERT TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Authenticated users can update credentials" ON client_credentials;
CREATE POLICY "Authenticated users can update credentials" ON client_credentials FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Authenticated users can delete credentials" ON client_credentials;
CREATE POLICY "Authenticated users can delete credentials" ON client_credentials FOR DELETE TO authenticated USING (true);

CREATE INDEX IF NOT EXISTS idx_client_credentials_client_id ON client_credentials(client_id);
