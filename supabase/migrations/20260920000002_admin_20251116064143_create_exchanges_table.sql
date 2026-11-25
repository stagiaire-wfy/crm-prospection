/*
  # Create exchanges table
*/

CREATE TABLE IF NOT EXISTS echanges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  type_echange text NOT NULL CHECK (type_echange IN ('appel', 'email', 'message', 'reunion', 'autre')),
  date_echange timestamptz NOT NULL DEFAULT now(),
  objet text NOT NULL,
  notes text DEFAULT '',
  duree_minutes integer,
  direction_appel text,
  created_by uuid REFERENCES users_internal(id) ON DELETE SET NULL,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE echanges ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can view all exchanges" ON echanges;
CREATE POLICY "Authenticated users can view all exchanges"
  ON echanges FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Authenticated users can create exchanges" ON echanges;
CREATE POLICY "Authenticated users can create exchanges"
  ON echanges FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = created_by);

DROP POLICY IF EXISTS "Users can update their own exchanges" ON echanges;
CREATE POLICY "Users can update their own exchanges"
  ON echanges FOR UPDATE TO authenticated
  USING (auth.uid() = created_by)
  WITH CHECK (auth.uid() = created_by);

DROP POLICY IF EXISTS "Users can delete their own exchanges" ON echanges;
CREATE POLICY "Users can delete their own exchanges"
  ON echanges FOR DELETE TO authenticated
  USING (auth.uid() = created_by);

CREATE INDEX IF NOT EXISTS idx_echanges_client_id ON echanges(client_id);
CREATE INDEX IF NOT EXISTS idx_echanges_date ON echanges(date_echange DESC);
CREATE INDEX IF NOT EXISTS idx_echanges_created_by ON echanges(created_by);
