-- Suivi durable des tirages de leads froids par espace, pays, ville et secteur.
CREATE TABLE IF NOT EXISTS public.lead_draw_tracking (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL DEFAULT public.current_brand_id() REFERENCES public.brands(id),
  country text NOT NULL CHECK (country IN ('France', 'Israël')),
  region text NOT NULL DEFAULT '',
  city text NOT NULL,
  sector text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'filled')),
  prospects_found integer NOT NULL DEFAULT 0 CHECK (prospects_found >= 0),
  searched_on date NOT NULL DEFAULT current_date,
  notes text NOT NULL DEFAULT '',
  created_by uuid DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lead_draw_tracking_brand_country
  ON public.lead_draw_tracking(brand_id, country, searched_on DESC);
CREATE INDEX IF NOT EXISTS idx_lead_draw_tracking_city_sector
  ON public.lead_draw_tracking(brand_id, lower(city), lower(sector));

ALTER TABLE public.lead_draw_tracking ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Active users view lead draws" ON public.lead_draw_tracking;
CREATE POLICY "Active users view lead draws"
  ON public.lead_draw_tracking FOR SELECT TO authenticated
  USING (
    public.is_active_user()
    AND brand_id = public.current_brand_id()
    AND public.has_brand_access(brand_id)
  );

DROP POLICY IF EXISTS "Active users add lead draws" ON public.lead_draw_tracking;
CREATE POLICY "Active users add lead draws"
  ON public.lead_draw_tracking FOR INSERT TO authenticated
  WITH CHECK (
    public.is_active_user()
    AND brand_id = public.current_brand_id()
    AND public.has_brand_access(brand_id)
    AND created_by = auth.uid()
  );

DROP POLICY IF EXISTS "Editors update lead draws" ON public.lead_draw_tracking;
CREATE POLICY "Editors update lead draws"
  ON public.lead_draw_tracking FOR UPDATE TO authenticated
  USING (
    public.can_modify()
    AND brand_id = public.current_brand_id()
    AND public.has_brand_access(brand_id)
  )
  WITH CHECK (
    public.can_modify()
    AND brand_id = public.current_brand_id()
    AND public.has_brand_access(brand_id)
  );

DROP POLICY IF EXISTS "Admins delete lead draws" ON public.lead_draw_tracking;
CREATE POLICY "Admins delete lead draws"
  ON public.lead_draw_tracking FOR DELETE TO authenticated
  USING (
    public.can_delete()
    AND brand_id = public.current_brand_id()
    AND public.has_brand_access(brand_id)
  );

DROP TRIGGER IF EXISTS update_lead_draw_tracking_updated_at ON public.lead_draw_tracking;
CREATE TRIGGER update_lead_draw_tracking_updated_at
  BEFORE UPDATE ON public.lead_draw_tracking
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

GRANT SELECT, INSERT, UPDATE, DELETE ON public.lead_draw_tracking TO authenticated;
GRANT ALL ON public.lead_draw_tracking TO service_role;
