/*
  # Fix echanges insert — drop FK to users_internal on created_by

  The root problem: created_by references users_internal(id), but new
  auth users are not yet in users_internal. This causes a FK violation on
  every insert attempt, before the BEFORE trigger can fire.

  Fix:
  1. Drop the FK constraint on echanges.created_by
  2. Keep created_by as a plain uuid (still stores the auth.uid())
  3. Relax the INSERT policy to allow any authenticated user
     (the user owns the row via created_by = auth.uid())
  4. Keep UPDATE/DELETE policies checking auth.uid() = created_by
*/

-- 1. Drop the old FK constraint
ALTER TABLE echanges DROP CONSTRAINT IF EXISTS echanges_created_by_fkey;

-- 2. Drop and recreate INSERT policy — allow any authenticated user
DROP POLICY IF EXISTS "Authenticated users can create exchanges" ON echanges;
CREATE POLICY "Authenticated users can create exchanges"
  ON echanges FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = created_by);

-- 3. Also ensure UPDATE policy doesn't block if created_by not in users_internal
DROP POLICY IF EXISTS "Users can update their own exchanges" ON echanges;
CREATE POLICY "Users can update their own exchanges"
  ON echanges FOR UPDATE
  TO authenticated
  USING (auth.uid() = created_by)
  WITH CHECK (auth.uid() = created_by);

DROP POLICY IF EXISTS "Users can delete their own exchanges" ON echanges;
CREATE POLICY "Users can delete their own exchanges"
  ON echanges FOR DELETE
  TO authenticated
  USING (auth.uid() = created_by);
