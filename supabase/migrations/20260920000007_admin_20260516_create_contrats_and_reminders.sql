/*
  # Contrats table + rappels sur devis et contrats

  ## Nouvelles tables
  - `contrats` : contrats clients avec upload PDF, statut, horodatage et rappels
  - `rappels` : rappels configurables liés à un devis ou un contrat

  ## Colonnes ajoutées
  - `devis.file_url` : URL du fichier PDF/devis uploadé
  - `devis.envoye_le` : date/heure d'envoi pour horodatage
  - `devis.rappels_actifs` : flag pour activer les rappels

  ## Sécurité
  - RLS activé sur toutes les nouvelles tables
  - Politiques séparées par opération
*/

-- 1. Ajouter colonnes manquantes sur devis
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='devis' AND column_name='file_url') THEN
    ALTER TABLE devis ADD COLUMN file_url text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='devis' AND column_name='envoye_le') THEN
    ALTER TABLE devis ADD COLUMN envoye_le timestamptz;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='devis' AND column_name='rappels_actifs') THEN
    ALTER TABLE devis ADD COLUMN rappels_actifs boolean DEFAULT false;
  END IF;
END $$;

-- 2. Table contrats
CREATE TABLE IF NOT EXISTS contrats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  numero text NOT NULL,
  titre text NOT NULL DEFAULT '',
  type_contrat text NOT NULL DEFAULT 'prestation',
  statut text NOT NULL DEFAULT 'brouillon',
  date_creation date NOT NULL DEFAULT CURRENT_DATE,
  date_signature date,
  date_debut date,
  date_fin date,
  montant_ht integer NOT NULL DEFAULT 0,
  tva_pourcent numeric(5,2) NOT NULL DEFAULT 20,
  montant_ttc integer NOT NULL DEFAULT 0,
  file_url text,
  notes text NOT NULL DEFAULT '',
  envoye_le timestamptz,
  rappels_actifs boolean NOT NULL DEFAULT false,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE contrats ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view contrats"
  ON contrats FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Authenticated users can create contrats"
  ON contrats FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = created_by);

CREATE POLICY "Authenticated users can update contrats"
  ON contrats FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Authenticated users can delete contrats"
  ON contrats FOR DELETE
  TO authenticated
  USING (true);

-- 3. Table rappels (liés à devis ou contrats)
CREATE TABLE IF NOT EXISTS rappels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type_document text NOT NULL CHECK (type_document IN ('devis', 'contrat')),
  document_id uuid NOT NULL,
  client_id uuid NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  delai_jours integer NOT NULL,
  reference_date timestamptz NOT NULL,
  due_date timestamptz NOT NULL,
  statut text NOT NULL DEFAULT 'en_attente' CHECK (statut IN ('en_attente', 'fait', 'ignore')),
  note text NOT NULL DEFAULT '',
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE rappels ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view rappels"
  ON rappels FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Authenticated users can create rappels"
  ON rappels FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = created_by);

CREATE POLICY "Authenticated users can update rappels"
  ON rappels FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Authenticated users can delete rappels"
  ON rappels FOR DELETE
  TO authenticated
  USING (true);

-- 4. Index pour performances
CREATE INDEX IF NOT EXISTS idx_contrats_client_id ON contrats(client_id);
CREATE INDEX IF NOT EXISTS idx_contrats_statut ON contrats(statut);
CREATE INDEX IF NOT EXISTS idx_rappels_document_id ON rappels(document_id);
CREATE INDEX IF NOT EXISTS idx_rappels_due_date ON rappels(due_date);
CREATE INDEX IF NOT EXISTS idx_rappels_statut ON rappels(statut);
