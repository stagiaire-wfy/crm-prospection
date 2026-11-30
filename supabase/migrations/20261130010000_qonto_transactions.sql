-- Paiements sortants Qonto. Le classement (pro / personnel / rémunération) est modifiable et jamais écrasé.
CREATE TABLE IF NOT EXISTS public.qonto_transactions (
  id text PRIMARY KEY,
  brand_id uuid NOT NULL REFERENCES public.brands(id),
  date_paiement date NOT NULL,
  libelle text NOT NULL,
  montant_cents integer NOT NULL,
  type_operation text,
  nature text NOT NULL DEFAULT 'a_classer' CHECK (nature IN ('pro','perso','remuneration','a_classer'))
);
CREATE INDEX IF NOT EXISTS idx_qonto_tx_date ON public.qonto_transactions (brand_id, date_paiement);
ALTER TABLE public.qonto_transactions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "wfy_admin_all" ON public.qonto_transactions;
CREATE POLICY "wfy_admin_all" ON public.qonto_transactions FOR ALL TO authenticated
  USING (public.is_wfy_admin() AND brand_id = public.current_brand_id())
  WITH CHECK (public.is_wfy_admin() AND brand_id = public.current_brand_id());
GRANT SELECT, UPDATE ON public.qonto_transactions TO authenticated;
GRANT ALL ON public.qonto_transactions TO service_role;

CREATE OR REPLACE FUNCTION public.qonto_import_transactions(p jsonb, p_brand uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n integer;
BEGIN
  INSERT INTO qonto_transactions (id, brand_id, date_paiement, libelle, montant_cents, type_operation, nature)
  SELECT t->>'id', p_brand,
    (coalesce(t->>'settled_at', t->>'emitted_at')::timestamptz AT TIME ZONE 'Europe/Paris')::date,
    coalesce(t->>'label', 'Paiement'), round((t->>'amount')::numeric * 100), t->>'operation_type',
    CASE
      WHEN t->>'operation_type' = 'transfer' AND t->>'label' ~* 'chekroun' THEN 'remuneration'
      WHEN t->>'operation_type' = 'qonto_fee' OR t->>'label' ~* '(anthropic|claude|openai|openrouter|elevenlabs|netlify|supabase|godaddy|yollacalls|urssaf|^ur 737)' THEN 'pro'
      ELSE 'a_classer'
    END
  FROM jsonb_array_elements(p) t
  WHERE t->>'side' = 'debit' AND t->>'status' = 'completed'
  ON CONFLICT (id) DO UPDATE SET date_paiement = excluded.date_paiement, libelle = excluded.libelle, montant_cents = excluded.montant_cents;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.qonto_import_transactions(jsonb, uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.qonto_import_transactions(jsonb, uuid) TO service_role;
