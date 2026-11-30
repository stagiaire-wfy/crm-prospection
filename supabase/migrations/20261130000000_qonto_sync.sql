-- Synchronisation Qonto (source de vérité de la facturation) et relances libres.

ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS qonto_id text, ADD COLUMN IF NOT EXISTS tva_intracom text;
ALTER TABLE public.factures ADD COLUMN IF NOT EXISTS qonto_id text, ADD COLUMN IF NOT EXISTS qonto_url text,
  ADD COLUMN IF NOT EXISTS avoir_ttc integer NOT NULL DEFAULT 0;
ALTER TABLE public.devis ADD COLUMN IF NOT EXISTS qonto_id text, ADD COLUMN IF NOT EXISTS qonto_url text;
ALTER TABLE public.abonnements ADD COLUMN IF NOT EXISTS libelle text,
  ADD COLUMN IF NOT EXISTS jour_facturation smallint CHECK (jour_facturation BETWEEN 1 AND 28);

CREATE UNIQUE INDEX IF NOT EXISTS clients_brand_qonto_key ON public.clients (brand_id, qonto_id);
CREATE INDEX IF NOT EXISTS idx_factures_qonto ON public.factures (qonto_id);

-- Les relances peuvent viser un devis, un contrat, une facture ou simplement un client.
ALTER TABLE public.rappels DROP CONSTRAINT IF EXISTS rappels_type_document_check;
ALTER TABLE public.rappels ADD CONSTRAINT rappels_type_document_check CHECK (type_document IN ('devis','contrat','facture','client'));

CREATE TABLE IF NOT EXISTS public.qonto_sync_state (
  brand_id uuid PRIMARY KEY REFERENCES public.brands(id),
  synced_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.qonto_sync_state ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "wfy_admin_read" ON public.qonto_sync_state;
CREATE POLICY "wfy_admin_read" ON public.qonto_sync_state FOR SELECT TO authenticated
  USING (public.is_wfy_admin() AND brand_id = public.current_brand_id());
GRANT SELECT ON public.qonto_sync_state TO authenticated;

-- Import idempotent d'objets au format de l'API Qonto. Aucune suppression ;
-- les fiches clients existantes ne sont que complétées (jamais écrasées).
CREATE OR REPLACE FUNCTION public.qonto_import(p jsonb, p_brand uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  c jsonb; f jsonb; v_client uuid; v_siren text; v_id uuid; v_ttc int; v_tva int; v_statut text;
  n_cli int := 0; n_fac int := 0; n_dev int := 0;
BEGIN
  FOR c IN SELECT * FROM jsonb_array_elements(
    coalesce(p->'clients','[]') ||
    coalesce((SELECT jsonb_agg(x->'client') FROM jsonb_array_elements(coalesce(p->'client_invoices','[]') || coalesce(p->'quotes','[]')) x WHERE x->'client'->>'id' IS NOT NULL),'[]'))
  LOOP
    v_siren := nullif(left(regexp_replace(coalesce(c->>'tax_identification_number',''), '\D', '', 'g'), 9), '');
    SELECT id INTO v_client FROM clients WHERE brand_id = p_brand AND (
      qonto_id = c->>'id'
      OR (qonto_id IS NULL AND (
        left(regexp_replace(coalesce(siret,''), '\D', '', 'g'), 9) = v_siren
        OR lower(trim(email)) = lower(nullif(trim(c->>'email'),'')))))
    ORDER BY (qonto_id = c->>'id') DESC NULLS LAST LIMIT 1;

    IF v_client IS NULL THEN
      INSERT INTO clients (brand_id, qonto_id, prenom, nom, entreprise, email, telephone, siret, tva_intracom, adresse, code_postal, ville, statut)
      VALUES (p_brand, c->>'id', coalesce(c->>'first_name',''), coalesce(c->>'last_name', c->>'name', ''), c->>'name',
        coalesce(c->>'email',''), c->>'phone_number', c->>'tax_identification_number', nullif(c->>'vat_number',''),
        c->'billing_address'->>'street_address', c->'billing_address'->>'zip_code', c->'billing_address'->>'city', 'prospect');
      n_cli := n_cli + 1;
    ELSE
      UPDATE clients SET qonto_id = c->>'id',
        entreprise = coalesce(nullif(entreprise,''), c->>'name'),
        telephone = coalesce(nullif(telephone,''), c->>'phone_number'),
        siret = coalesce(nullif(siret,''), c->>'tax_identification_number'),
        tva_intracom = coalesce(tva_intracom, nullif(c->>'vat_number','')),
        adresse = coalesce(nullif(adresse,''), c->'billing_address'->>'street_address'),
        code_postal = coalesce(nullif(code_postal,''), c->'billing_address'->>'zip_code'),
        ville = coalesce(nullif(ville,''), c->'billing_address'->>'city')
      WHERE id = v_client;
    END IF;
  END LOOP;

  FOR f IN SELECT * FROM jsonb_array_elements(coalesce(p->'client_invoices','[]')) LOOP
    SELECT id INTO v_client FROM clients WHERE brand_id = p_brand AND qonto_id = f->'client'->>'id';
    CONTINUE WHEN v_client IS NULL OR nullif(f->>'number','') IS NULL;
    v_ttc := round((f->'total_amount'->>'value')::numeric * 100);
    v_tva := round(coalesce(f->'vat_amount'->>'value','0')::numeric * 100);
    v_statut := CASE f->>'status' WHEN 'paid' THEN 'payee' WHEN 'canceled' THEN 'annulee' WHEN 'draft' THEN 'brouillon'
      ELSE CASE WHEN (f->>'due_date')::date < current_date THEN 'en_retard' ELSE 'envoyee' END END;
    INSERT INTO factures (brand_id, client_id, numero, qonto_id, qonto_url, date_emission, date_echeance, statut, total_ht, total_ttc, tva_pourcent, paid_at, objet)
    VALUES (p_brand, v_client, f->>'number', f->>'id', f->>'invoice_url', (f->>'issue_date')::date,
      coalesce(f->>'due_date', f->>'issue_date')::date, v_statut::facture_status, v_ttc - v_tva, v_ttc,
      CASE WHEN v_ttc > v_tva THEN round(v_tva * 100.0 / (v_ttc - v_tva), 2) ELSE 0 END,
      (f->>'paid_at')::timestamptz,
      (SELECT string_agg(i->>'title', ' + ') FROM jsonb_array_elements(f->'items') i))
    ON CONFLICT (brand_id, numero) DO UPDATE SET
      client_id = excluded.client_id, qonto_id = excluded.qonto_id, qonto_url = excluded.qonto_url,
      date_emission = excluded.date_emission, date_echeance = excluded.date_echeance, statut = excluded.statut,
      total_ht = excluded.total_ht, total_ttc = excluded.total_ttc, tva_pourcent = excluded.tva_pourcent,
      paid_at = excluded.paid_at, objet = excluded.objet;
    n_fac := n_fac + 1;
  END LOOP;

  FOR f IN SELECT * FROM jsonb_array_elements(coalesce(p->'quotes','[]')) LOOP
    SELECT id INTO v_client FROM clients WHERE brand_id = p_brand AND qonto_id = f->'client'->>'id';
    CONTINUE WHEN v_client IS NULL OR nullif(f->>'number','') IS NULL;
    v_ttc := round((f->'total_amount'->>'value')::numeric * 100);
    v_tva := round(coalesce(f->'vat_amount'->>'value','0')::numeric * 100);
    v_statut := CASE f->>'status' WHEN 'approved' THEN 'accepte' WHEN 'canceled' THEN 'refuse'
      ELSE CASE WHEN (f->>'expiry_date')::date < current_date THEN 'expire' ELSE 'envoye' END END;
    INSERT INTO devis (brand_id, client_id, numero, qonto_id, qonto_url, date_emission, date_validite, statut, total_ht, total_ttc)
    VALUES (p_brand, v_client, f->>'number', f->>'id', f->>'quote_url', (f->>'issue_date')::date, (f->>'expiry_date')::date,
      v_statut::devis_status, v_ttc - v_tva, v_ttc)
    ON CONFLICT (brand_id, numero) DO UPDATE SET
      qonto_id = excluded.qonto_id, qonto_url = excluded.qonto_url, statut = excluded.statut,
      total_ht = excluded.total_ht, total_ttc = excluded.total_ttc, date_validite = excluded.date_validite;
    n_dev := n_dev + 1;
  END LOOP;

  UPDATE factures x SET avoir_ttc = a.total FROM (
    SELECT n->>'invoice_id' AS inv, sum(abs(round((n->'total_amount'->>'value')::numeric * 100)))::int AS total
    FROM jsonb_array_elements(coalesce(p->'credit_notes','[]')) n GROUP BY 1) a
  WHERE x.brand_id = p_brand AND x.qonto_id = a.inv;

  UPDATE clients SET statut = 'client' WHERE brand_id = p_brand AND statut IN ('prospect','en_negociation')
    AND EXISTS (SELECT 1 FROM factures x WHERE x.client_id = clients.id AND x.statut = 'payee');

  INSERT INTO qonto_sync_state (brand_id, synced_at) VALUES (p_brand, now())
  ON CONFLICT (brand_id) DO UPDATE SET synced_at = now();

  RETURN jsonb_build_object('nouveaux_clients', n_cli, 'factures', n_fac, 'devis', n_dev);
END $$;
REVOKE ALL ON FUNCTION public.qonto_import(jsonb, uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.qonto_import(jsonb, uuid) TO service_role;

-- Tout nouvel abonnement est facturé par défaut le jour de son démarrage (28 au plus).
CREATE OR REPLACE FUNCTION public.abonnement_jour_defaut() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.jour_facturation := coalesce(NEW.jour_facturation, least(extract(day FROM NEW.date_debut)::int, 28));
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS set_abonnement_jour ON public.abonnements;
CREATE TRIGGER set_abonnement_jour BEFORE INSERT ON public.abonnements FOR EACH ROW EXECUTE FUNCTION public.abonnement_jour_defaut();
