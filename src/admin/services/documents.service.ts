// @ts-nocheck -- code importé de Crm-wfy, typage à nettoyer progressivement
import { supabase } from '../lib/supabase';
import { emailService } from './email.service';

const toBase64 = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

const escapeHtml = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Envoie un devis ou une facture (PDF en pièce jointe) au client via la fonction send-email, puis journalise l'envoi.
export async function sendDocumentByEmail(opts: { kind: 'devis' | 'facture'; id: string; numero: string; clientId: string; pdfPath: string | null }) {
  const { kind, id, numero, clientId, pdfPath } = opts;
  if (!pdfPath) throw new Error('Aucun PDF n\'est rattaché à ce document.');
  const { data: client, error: cErr } = await supabase.from('clients').select('prenom, nom, email').eq('id', clientId).single();
  if (cErr || !client?.email) throw new Error('Adresse email du client introuvable.');

  const { data: file, error: dErr } = await supabase.storage.from('documents').download(pdfPath);
  if (dErr || !file) throw new Error('Impossible de lire le PDF : ' + (dErr?.message ?? 'fichier absent'));

  const label = kind === 'devis' ? 'devis' : 'facture';
  const subject = `${kind === 'devis' ? 'Devis' : 'Facture'} ${numero} – WebFitYou`;
  const text = `Bonjour ${client.prenom},\n\nVeuillez trouver ci-joint ${kind === 'devis' ? 'votre devis' : 'votre facture'} ${numero}.\n\nN'hésitez pas à me contacter pour toute question.\n\nCordialement,\nL'équipe WebFitYou`;
  const html = `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.6;color:#171717"><p>Bonjour ${escapeHtml(client.prenom)},</p><p>Veuillez trouver ci-joint ${kind === 'devis' ? 'votre devis' : 'votre facture'} <strong>${escapeHtml(numero)}</strong>.</p><p>N'hésitez pas à me contacter pour toute question.</p><p>Cordialement,<br/>L'équipe WebFitYou</p></div>`;

  const { data, error } = await supabase.functions.invoke('send-email', {
    body: { to: client.email, subject, html, text, brand_code: 'webfityou', attachment: { filename: `${label}_${numero}.pdf`, contentType: 'application/pdf', contentBase64: await toBase64(file) } },
  });
  const failure = error ? await (error.context?.json?.().catch(() => null)) : null;
  const ok = !error && data?.success;
  await emailService.logEmail({ client_id: clientId, type: kind, subject, to_email: client.email, status: ok ? 'envoye' : 'erreur', error_message: ok ? undefined : (failure?.error ?? error?.message ?? data?.error), related_devis_id: kind === 'devis' ? id : undefined, related_facture_id: kind === 'facture' ? id : undefined });
  if (!ok) throw new Error(failure?.error ?? data?.error ?? error?.message ?? 'Envoi impossible.');

  const now = new Date().toISOString();
  if (kind === 'devis') await supabase.from('devis').update({ statut: 'envoye', envoye_le: now }).eq('id', id).eq('statut', 'brouillon');
  else await supabase.from('factures').update({ statut: 'envoyee' }).eq('id', id).eq('statut', 'brouillon');
  return client.email as string;
}

// Crée une facture brouillon à partir d'un devis accepté (une seule facture par devis).
export async function convertDevisToFacture(devisId: string): Promise<{ numero: string; existing: boolean }> {
  const { data: existing } = await supabase.from('factures').select('numero').eq('related_devis_id', devisId).limit(1).maybeSingle();
  if (existing) return { numero: existing.numero, existing: true };

  const { data: devis, error } = await supabase.from('devis').select('*').eq('id', devisId).single();
  if (error || !devis) throw new Error('Devis introuvable.');
  const { data: settings } = await supabase.from('company_settings').select('payment_delay_days').limit(1).maybeSingle();
  const { data: { user } } = await supabase.auth.getUser();
  const echeance = new Date(); echeance.setDate(echeance.getDate() + (settings?.payment_delay_days ?? 30));

  const { data: facture, error: iErr } = await supabase.from('factures').insert({
    legal_entity: devis.legal_entity, client_id: devis.client_id, numero: '', statut: 'brouillon', date_emission: new Date().toISOString().slice(0, 10), date_echeance: echeance.toISOString().slice(0, 10),
    total_ht: devis.total_ht, tva_pourcent: devis.tva_pourcent, total_ttc: devis.total_ttc, related_devis_id: devis.id, created_by_user_id: user?.id ?? null,
    objet: devis.objet ?? null, lignes: devis.lignes ?? null, notes: devis.notes ?? null, conditions: devis.conditions ?? null,
  }).select('numero').single();
  if (iErr) throw new Error(iErr.message);
  return { numero: facture.numero, existing: false };
}

// Envoie un rapport PDF enregistré au client et trace l'envoi (statut du rapport + journal d'événements).
export async function sendReportByEmail(opts: { reportId: string; clientId: string; to: string; titre: string; periode: string; pdfPath: string }) {
  const { reportId, clientId, to, titre, periode, pdfPath } = opts;
  const { data: client } = await supabase.from('clients').select('prenom').eq('id', clientId).single();
  const log = (type: string, detail?: string) => supabase.from('client_report_events').insert({ report_id: reportId, type, detail: detail ?? null });
  try {
    const { data: file, error: dErr } = await supabase.storage.from('documents').download(pdfPath);
    if (dErr || !file) throw new Error('Impossible de lire le PDF : ' + (dErr?.message ?? 'fichier absent'));
    const subject = `${titre} – ${periode}`;
    const text = `Bonjour ${client?.prenom ?? ''},\n\nVous trouverez ci-joint votre rapport d'activité (${periode}) avec l'ensemble des statistiques et des actions menées.\n\nN'hésitez pas à me contacter si vous souhaitez en discuter.\n\nCordialement,\nL'équipe WebFitYou`;
    const html = `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.6;color:#171717"><p>Bonjour ${escapeHtml(client?.prenom ?? '')},</p><p>Vous trouverez ci-joint votre rapport d'activité (<strong>${escapeHtml(periode)}</strong>) avec l'ensemble des statistiques et des actions menées.</p><p>N'hésitez pas à me contacter si vous souhaitez en discuter.</p><p>Cordialement,<br/>L'équipe WebFitYou</p></div>`;
    const { data, error } = await supabase.functions.invoke('send-email', { body: { to, subject, html, text, brand_code: 'webfityou', attachment: { filename: `${titre.replace(/[^\w-]+/g, '_')}.pdf`, contentType: 'application/pdf', contentBase64: await toBase64(file) } } });
    const failure = error ? await (error.context?.json?.().catch(() => null)) : null;
    if (error || !data?.success) throw new Error(failure?.error ?? data?.error ?? error?.message ?? 'Envoi impossible.');
    await supabase.from('client_reports').update({ statut: 'envoye', sent_at: new Date().toISOString(), sent_to: to }).eq('id', reportId);
    await log('envoye', to);
    await emailService.logEmail({ client_id: clientId, type: 'rapport_seo', subject, to_email: to, status: 'envoye' });
  } catch (e) {
    await log('erreur_envoi', e.message);
    throw e;
  }
}
