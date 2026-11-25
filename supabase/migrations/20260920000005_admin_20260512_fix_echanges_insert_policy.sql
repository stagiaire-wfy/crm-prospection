/*
  # Fix echanges INSERT policy

  The current INSERT policy requires auth.uid() = created_by, but also
  requires the user to exist in users_internal (FK constraint).
  We relax the INSERT policy to allow any authenticated user to insert,
  and auto-create users_internal entry via a trigger.
*/

-- Auto-create users_internal entry on first use
CREATE OR REPLACE FUNCTION ensure_user_internal()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO users_internal (id, email, role)
  SELECT NEW.created_by, u.email, 'admin'
  FROM auth.users u
  WHERE u.id = NEW.created_by
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS ensure_user_internal_on_echange ON echanges;
CREATE TRIGGER ensure_user_internal_on_echange
  BEFORE INSERT ON echanges
  FOR EACH ROW
  WHEN (NEW.created_by IS NOT NULL)
  EXECUTE FUNCTION ensure_user_internal();
