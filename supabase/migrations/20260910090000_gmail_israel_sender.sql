/* Routage hybride : Epiderme France via Resend, Epiderm Israel via Gmail. */

ALTER TABLE public.brand_email_senders
  DROP CONSTRAINT IF EXISTS brand_email_senders_provider_check;
ALTER TABLE public.brand_email_senders
  ADD CONSTRAINT brand_email_senders_provider_check
  CHECK (provider IN ('resend', 'gmail'));

UPDATE public.brand_email_senders
SET
  provider = 'resend',
  secret_name = 'RESEND_API_KEY_EPIDERME',
  updated_at = now()
WHERE brand_id = '22222222-2222-4222-8222-222222222222'
  AND code = 'epiderme_fr';

UPDATE public.brand_email_senders
SET
  provider = 'gmail',
  from_name = 'Epiderm AI',
  from_email = 'epidermai.il@gmail.com',
  reply_to = 'epidermai.il@gmail.com',
  secret_name = 'GMAIL_ISRAEL',
  updated_at = now()
WHERE brand_id = '22222222-2222-4222-8222-222222222222'
  AND code = 'epiderm_il';
