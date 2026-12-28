-- Les entités juridiques sont distinctes des espaces de marque.
CREATE TABLE public.legal_entities (
 brand_id uuid NOT NULL REFERENCES public.brands(id), code text NOT NULL,
 name text NOT NULL, legal_form text NOT NULL, PRIMARY KEY(brand_id,code)
);
INSERT INTO public.legal_entities SELECT id, 'webfityou', name, 'micro' FROM public.brands;
UPDATE public.legal_entities SET name='WebFitYou' WHERE brand_id='11111111-1111-4111-8111-111111111111';
INSERT INTO public.legal_entities VALUES ('11111111-1111-4111-8111-111111111111','digital-ia','Digital IA','sasu');
ALTER TABLE public.factures ADD COLUMN legal_entity text NOT NULL DEFAULT 'webfityou', ADD FOREIGN KEY (brand_id,legal_entity) REFERENCES public.legal_entities(brand_id,code);
ALTER TABLE public.devis ADD COLUMN legal_entity text NOT NULL DEFAULT 'webfityou', ADD FOREIGN KEY (brand_id,legal_entity) REFERENCES public.legal_entities(brand_id,code);
ALTER TABLE public.contrats ADD COLUMN legal_entity text NOT NULL DEFAULT 'webfityou', ADD FOREIGN KEY (brand_id,legal_entity) REFERENCES public.legal_entities(brand_id,code);
ALTER TABLE public.abonnements ADD COLUMN legal_entity text NOT NULL DEFAULT 'webfityou', ADD FOREIGN KEY (brand_id,legal_entity) REFERENCES public.legal_entities(brand_id,code);
ALTER TABLE public.depenses ADD COLUMN legal_entity text NOT NULL DEFAULT 'webfityou', ADD FOREIGN KEY (brand_id,legal_entity) REFERENCES public.legal_entities(brand_id,code);
ALTER TABLE public.qonto_transactions ADD COLUMN legal_entity text NOT NULL DEFAULT 'webfityou', ADD FOREIGN KEY (brand_id,legal_entity) REFERENCES public.legal_entities(brand_id,code);
ALTER TABLE public.qonto_sync_state ADD COLUMN legal_entity text NOT NULL DEFAULT 'webfityou', ADD FOREIGN KEY (brand_id,legal_entity) REFERENCES public.legal_entities(brand_id,code);
ALTER TABLE public.qonto_sync_state DROP CONSTRAINT qonto_sync_state_pkey;
ALTER TABLE public.qonto_sync_state ADD PRIMARY KEY(brand_id,legal_entity);
ALTER TABLE public.qonto_transactions ADD COLUMN side text NOT NULL DEFAULT 'debit' CHECK(side IN ('debit','credit')),
 ADD COLUMN revenue_ht_cents bigint CHECK(revenue_ht_cents >= 0), ADD COLUMN revenue_note text,
 ADD COLUMN internal_transfer boolean NOT NULL DEFAULT false;
ALTER TABLE public.qonto_transactions ADD CHECK (NOT internal_transfer OR revenue_ht_cents IS NULL);
DROP INDEX public.factures_brand_numero_key;
DROP INDEX public.devis_brand_numero_key;
CREATE UNIQUE INDEX factures_entity_numero_key ON public.factures(brand_id,legal_entity,numero);
CREATE UNIQUE INDEX devis_entity_numero_key ON public.devis(brand_id,legal_entity,numero);
CREATE TABLE public.qonto_client_links (
 brand_id uuid NOT NULL, legal_entity text NOT NULL, qonto_id text NOT NULL,
 client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
 PRIMARY KEY(brand_id,legal_entity,qonto_id), FOREIGN KEY(brand_id,legal_entity) REFERENCES public.legal_entities(brand_id,code)
);
INSERT INTO public.qonto_client_links SELECT brand_id,'webfityou',qonto_id,id FROM public.clients WHERE qonto_id IS NOT NULL;
CREATE TABLE public.vat_year_settings (
 brand_id uuid NOT NULL DEFAULT public.current_brand_id(), legal_entity text NOT NULL DEFAULT 'webfityou',
 year integer NOT NULL CHECK(year BETWEEN 2020 AND 2100), base_limit_cents bigint CHECK(base_limit_cents>0),
 increased_limit_cents bigint CHECK(increased_limit_cents>=base_limit_cents),
 prior_revenue_cents bigint CHECK(prior_revenue_cents>=0), adjustment_cents bigint NOT NULL DEFAULT 0,
 note text NOT NULL DEFAULT '', PRIMARY KEY(brand_id,legal_entity,year),
 FOREIGN KEY(brand_id,legal_entity) REFERENCES public.legal_entities(brand_id,code)
);
CREATE TABLE public.client_geo_checks (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), brand_id uuid NOT NULL DEFAULT public.current_brand_id() REFERENCES public.brands(id),
 client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE, date date NOT NULL DEFAULT current_date,
 engine text NOT NULL, query text NOT NULL, mentioned boolean NOT NULL DEFAULT false, source_url text, notes text
);
CREATE TABLE public.client_recurring_emails (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), brand_id uuid NOT NULL DEFAULT public.current_brand_id() REFERENCES public.brands(id),
 client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE, subject text NOT NULL, body text NOT NULL,
 next_date date NOT NULL, frequency text NOT NULL CHECK(frequency IN ('monthly','quarterly','yearly')),
 active boolean NOT NULL DEFAULT true, last_prepared_at timestamptz
);
ALTER TABLE public.legal_entities ENABLE ROW LEVEL SECURITY;
CREATE POLICY wfy_admin_all ON public.legal_entities FOR ALL TO authenticated USING(public.is_wfy_admin() AND brand_id=public.current_brand_id()) WITH CHECK(public.is_wfy_admin() AND brand_id=public.current_brand_id());
GRANT SELECT, INSERT, UPDATE, DELETE ON public.legal_entities TO authenticated;
GRANT ALL ON public.legal_entities TO service_role;
ALTER TABLE public.qonto_client_links ENABLE ROW LEVEL SECURITY;
CREATE POLICY wfy_admin_all ON public.qonto_client_links FOR ALL TO authenticated USING(public.is_wfy_admin() AND brand_id=public.current_brand_id()) WITH CHECK(public.is_wfy_admin() AND brand_id=public.current_brand_id());
GRANT SELECT, INSERT, UPDATE, DELETE ON public.qonto_client_links TO authenticated;
GRANT ALL ON public.qonto_client_links TO service_role;
ALTER TABLE public.vat_year_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY wfy_admin_all ON public.vat_year_settings FOR ALL TO authenticated USING(public.is_wfy_admin() AND brand_id=public.current_brand_id()) WITH CHECK(public.is_wfy_admin() AND brand_id=public.current_brand_id());
GRANT SELECT, INSERT, UPDATE, DELETE ON public.vat_year_settings TO authenticated;
GRANT ALL ON public.vat_year_settings TO service_role;
ALTER TABLE public.client_geo_checks ENABLE ROW LEVEL SECURITY;
CREATE POLICY wfy_admin_all ON public.client_geo_checks FOR ALL TO authenticated USING(public.is_wfy_admin() AND brand_id=public.current_brand_id()) WITH CHECK(public.is_wfy_admin() AND brand_id=public.current_brand_id());
GRANT SELECT, INSERT, UPDATE, DELETE ON public.client_geo_checks TO authenticated;
GRANT ALL ON public.client_geo_checks TO service_role;
ALTER TABLE public.client_recurring_emails ENABLE ROW LEVEL SECURITY;
CREATE POLICY wfy_admin_all ON public.client_recurring_emails FOR ALL TO authenticated USING(public.is_wfy_admin() AND brand_id=public.current_brand_id()) WITH CHECK(public.is_wfy_admin() AND brand_id=public.current_brand_id());
GRANT SELECT, INSERT, UPDATE, DELETE ON public.client_recurring_emails TO authenticated;
GRANT ALL ON public.client_recurring_emails TO service_role;
CREATE OR REPLACE FUNCTION public.qonto_import_entity(p jsonb, p_brand uuid, p_entity text)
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
      id = (SELECT client_id FROM qonto_client_links WHERE brand_id=p_brand AND legal_entity=p_entity AND qonto_id=c->>'id')
      OR ((
        left(regexp_replace(coalesce(siret,''), '\D', '', 'g'), 9) = v_siren
        OR lower(trim(email)) = lower(nullif(trim(c->>'email'),'')))))
    ORDER BY (id = (SELECT client_id FROM qonto_client_links WHERE brand_id=p_brand AND legal_entity=p_entity AND qonto_id=c->>'id')) DESC NULLS LAST LIMIT 1;

    IF v_client IS NULL THEN
      INSERT INTO clients (brand_id, qonto_id, prenom, nom, entreprise, email, telephone, siret, tva_intracom, adresse, code_postal, ville, statut)
      VALUES (p_brand, CASE WHEN p_entity='webfityou' THEN c->>'id' END, coalesce(c->>'first_name',''), coalesce(c->>'last_name', c->>'name', ''), c->>'name',
        coalesce(c->>'email',''), c->>'phone_number', c->>'tax_identification_number', nullif(c->>'vat_number',''),
        c->'billing_address'->>'street_address', c->'billing_address'->>'zip_code', c->'billing_address'->>'city', 'prospect') RETURNING id INTO v_client;
      n_cli := n_cli + 1;
    ELSE
      UPDATE clients SET qonto_id = CASE WHEN p_entity='webfityou' THEN c->>'id' ELSE qonto_id END,
        entreprise = coalesce(nullif(entreprise,''), c->>'name'),
        telephone = coalesce(nullif(telephone,''), c->>'phone_number'),
        siret = coalesce(nullif(siret,''), c->>'tax_identification_number'),
        tva_intracom = coalesce(tva_intracom, nullif(c->>'vat_number','')),
        adresse = coalesce(nullif(adresse,''), c->'billing_address'->>'street_address'),
        code_postal = coalesce(nullif(code_postal,''), c->'billing_address'->>'zip_code'),
        ville = coalesce(nullif(ville,''), c->'billing_address'->>'city')
      WHERE id = v_client;
    END IF;
    INSERT INTO qonto_client_links VALUES(p_brand,p_entity,c->>'id',v_client) ON CONFLICT(brand_id,legal_entity,qonto_id) DO NOTHING;
  END LOOP;

  FOR f IN SELECT * FROM jsonb_array_elements(coalesce(p->'client_invoices','[]')) LOOP
    SELECT client_id INTO v_client FROM qonto_client_links WHERE brand_id=p_brand AND legal_entity=p_entity AND qonto_id=f->'client'->>'id';
    CONTINUE WHEN v_client IS NULL OR nullif(f->>'number','') IS NULL;
    v_ttc := round((f->'total_amount'->>'value')::numeric * 100);
    v_tva := round(coalesce(f->'vat_amount'->>'value','0')::numeric * 100);
    v_statut := CASE f->>'status' WHEN 'paid' THEN 'payee' WHEN 'canceled' THEN 'annulee' WHEN 'draft' THEN 'brouillon'
      ELSE CASE WHEN (f->>'due_date')::date < current_date THEN 'en_retard' ELSE 'envoyee' END END;
    INSERT INTO factures (brand_id, legal_entity, client_id, numero, qonto_id, qonto_url, date_emission, date_echeance, statut, total_ht, total_ttc, tva_pourcent, paid_at, objet)
    VALUES (p_brand, p_entity, v_client, f->>'number', f->>'id', f->>'invoice_url', (f->>'issue_date')::date,
      coalesce(f->>'due_date', f->>'issue_date')::date, v_statut::facture_status, v_ttc - v_tva, v_ttc,
      CASE WHEN v_ttc > v_tva THEN round(v_tva * 100.0 / (v_ttc - v_tva), 2) ELSE 0 END,
      (f->>'paid_at')::timestamptz,
      (SELECT string_agg(i->>'title', ' + ') FROM jsonb_array_elements(f->'items') i))
    ON CONFLICT (brand_id, legal_entity, numero) DO UPDATE SET
      client_id = excluded.client_id, qonto_id = excluded.qonto_id, qonto_url = excluded.qonto_url,
      date_emission = excluded.date_emission, date_echeance = excluded.date_echeance, statut = excluded.statut,
      total_ht = excluded.total_ht, total_ttc = excluded.total_ttc, tva_pourcent = excluded.tva_pourcent,
      paid_at = excluded.paid_at, objet = excluded.objet;
    n_fac := n_fac + 1;
  END LOOP;

  FOR f IN SELECT * FROM jsonb_array_elements(coalesce(p->'quotes','[]')) LOOP
    SELECT client_id INTO v_client FROM qonto_client_links WHERE brand_id=p_brand AND legal_entity=p_entity AND qonto_id=f->'client'->>'id';
    CONTINUE WHEN v_client IS NULL OR nullif(f->>'number','') IS NULL;
    v_ttc := round((f->'total_amount'->>'value')::numeric * 100);
    v_tva := round(coalesce(f->'vat_amount'->>'value','0')::numeric * 100);
    v_statut := CASE f->>'status' WHEN 'approved' THEN 'accepte' WHEN 'canceled' THEN 'refuse'
      ELSE CASE WHEN (f->>'expiry_date')::date < current_date THEN 'expire' ELSE 'envoye' END END;
    INSERT INTO devis (brand_id, legal_entity, client_id, numero, qonto_id, qonto_url, date_emission, date_validite, statut, total_ht, total_ttc)
    VALUES (p_brand, p_entity, v_client, f->>'number', f->>'id', f->>'quote_url', (f->>'issue_date')::date, (f->>'expiry_date')::date,
      v_statut::devis_status, v_ttc - v_tva, v_ttc)
    ON CONFLICT (brand_id, legal_entity, numero) DO UPDATE SET
      qonto_id = excluded.qonto_id, qonto_url = excluded.qonto_url, statut = excluded.statut,
      total_ht = excluded.total_ht, total_ttc = excluded.total_ttc, date_validite = excluded.date_validite;
    n_dev := n_dev + 1;
  END LOOP;

  UPDATE factures x SET avoir_ttc = a.total FROM (
    SELECT n->>'invoice_id' AS inv, sum(abs(round((n->'total_amount'->>'value')::numeric * 100)))::int AS total
    FROM jsonb_array_elements(coalesce(p->'credit_notes','[]')) n GROUP BY 1) a
  WHERE x.brand_id = p_brand AND x.legal_entity=p_entity AND x.qonto_id = a.inv;

  UPDATE clients SET statut = 'client' WHERE brand_id = p_brand AND statut IN ('prospect','en_negociation')
    AND EXISTS (SELECT 1 FROM factures x WHERE x.client_id = clients.id AND x.statut = 'payee');

  INSERT INTO qonto_sync_state (brand_id, legal_entity, synced_at) VALUES (p_brand, p_entity, now())
  ON CONFLICT (brand_id,legal_entity) DO UPDATE SET synced_at = now();

  RETURN jsonb_build_object('nouveaux_clients', n_cli, 'factures', n_fac, 'devis', n_dev);
END $$;
REVOKE ALL ON FUNCTION public.qonto_import_entity(jsonb, uuid, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.qonto_import_entity(jsonb, uuid, text) TO service_role;

CREATE OR REPLACE FUNCTION public.qonto_import(p jsonb,p_brand uuid) RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$ SELECT public.qonto_import_entity(p,p_brand,'webfityou') $$;
REVOKE ALL ON FUNCTION public.qonto_import(jsonb,uuid) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.qonto_import(jsonb,uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.qonto_import_transactions_entity(p jsonb, p_brand uuid, p_entity text)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n integer;
BEGIN
  INSERT INTO qonto_transactions (id, brand_id, legal_entity, side, date_paiement, libelle, montant_cents, type_operation, nature)
  SELECT CASE WHEN p_entity='webfityou' THEN t->>'id' ELSE p_entity || ':' || (t->>'id') END, p_brand, p_entity, t->>'side',
    (coalesce(t->>'settled_at', t->>'emitted_at')::timestamptz AT TIME ZONE 'Europe/Paris')::date,
    coalesce(t->>'label', 'Paiement'), round((t->>'amount')::numeric * 100), t->>'operation_type',
    CASE
      WHEN t->>'operation_type' = 'transfer' AND t->>'label' ~* 'chekroun' THEN 'remuneration'
      WHEN t->>'operation_type' = 'qonto_fee' OR t->>'label' ~* '(anthropic|claude|openai|openrouter|elevenlabs|netlify|supabase|godaddy|yollacalls|urssaf|^ur 737)' THEN 'pro'
      ELSE 'a_classer'
    END
  FROM jsonb_array_elements(p) t
  WHERE t->>'side' IN ('debit','credit') AND t->>'status' = 'completed'
  ON CONFLICT (id) DO UPDATE SET date_paiement = excluded.date_paiement, libelle = excluded.libelle, montant_cents = excluded.montant_cents;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.qonto_import_transactions_entity(jsonb, uuid, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.qonto_import_transactions_entity(jsonb, uuid, text) TO service_role;
CREATE OR REPLACE FUNCTION public.qonto_import_all(p jsonb,p_brand uuid,p_entity text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb; n integer;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtext(p_brand::text || p_entity));
 result := public.qonto_import_entity(p,p_brand,p_entity);
 n := public.qonto_import_transactions_entity(p->'transactions',p_brand,p_entity);
 RETURN result || jsonb_build_object('paiements',n);
END $$;
REVOKE ALL ON FUNCTION public.qonto_import_all(jsonb,uuid,text) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.qonto_import_all(jsonb,uuid,text) TO service_role;

-- Les comptes et correspondances Qonto sont administrés par l'import serveur.
REVOKE INSERT, UPDATE, DELETE ON public.legal_entities, public.qonto_client_links FROM authenticated;
CREATE INDEX client_geo_checks_client_date ON public.client_geo_checks(client_id,date);
CREATE INDEX client_recurring_emails_due ON public.client_recurring_emails(brand_id,next_date) WHERE active;
CREATE INDEX qonto_transactions_entity_date ON public.qonto_transactions(brand_id,legal_entity,date_paiement);

CREATE FUNCTION public.check_client_tracking_brand() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.clients WHERE id=NEW.client_id AND brand_id=NEW.brand_id) THEN
  RAISE EXCEPTION 'Le client doit appartenir au même espace';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER check_geo_client BEFORE INSERT OR UPDATE ON public.client_geo_checks FOR EACH ROW EXECUTE FUNCTION public.check_client_tracking_brand();
CREATE TRIGGER check_recurring_client BEFORE INSERT OR UPDATE ON public.client_recurring_emails FOR EACH ROW EXECUTE FUNCTION public.check_client_tracking_brand();
