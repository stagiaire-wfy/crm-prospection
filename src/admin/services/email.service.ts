// @ts-nocheck -- code importé de Crm-wfy, typage à nettoyer progressivement
import { supabase } from '../lib/supabase';

/**
 * Service d'email abstrait
 *
 * CONFIGURATION REQUISE:
 * Pour utiliser ce service en production, configurer un provider d'email:
 *
 * Option 1 - Supabase Edge Function avec SMTP:
 * - Créer une Edge Function qui envoie les emails via SMTP
 * - Configurer les variables d'environnement SMTP dans Supabase
 *
 * Option 2 - SendGrid / Resend / autre service:
 * - Installer le SDK approprié (ex: @sendgrid/mail, resend)
 * - Ajouter la clé API dans les variables d'environnement
 * - Implémenter l'envoi via l'API du service
 *
 * Option 3 - Edge Function avec service tiers:
 * - Créer une Edge Function qui appelle l'API du service d'email
 * - Stocker les clés API dans les secrets Supabase
 */

export interface EmailData {
  to: string;
  subject: string;
  html: string;
  attachments?: Array<{
    filename: string;
    content: string;
    contentType: string;
  }>;
}

export interface EmailLogData {
  client_id?: string;
  type: 'devis' | 'facture' | 'relance' | 'rapport_seo' | 'autre';
  subject: string;
  to_email: string;
  related_devis_id?: string;
  related_facture_id?: string;
  related_report_id?: string;
}

class EmailService {
  async sendEmail(emailData: EmailData, logData: EmailLogData): Promise<void> {
    try {
      // TODO: Implémenter l'envoi réel d'email via le provider configuré
      // Pour l'instant, on simule l'envoi et on log uniquement

      // Exemple avec une Edge Function:
      // const response = await fetch(`${supabaseUrl}/functions/v1/send-email`, {
      //   method: 'POST',
      //   headers: {
      //     'Authorization': `Bearer ${supabaseAnonKey}`,
      //     'Content-Type': 'application/json',
      //   },
      //   body: JSON.stringify(emailData)
      // });

      console.log('Email would be sent:', emailData);

      await this.logEmail({
        ...logData,
        status: 'envoye'
      });
    } catch (error) {
      console.error('Error sending email:', error);

      await this.logEmail({
        ...logData,
        status: 'erreur',
        error_message: error instanceof Error ? error.message : 'Unknown error'
      });

      throw error;
    }
  }

  async logEmail(data: EmailLogData & { status: 'envoye' | 'erreur'; error_message?: string }) {
    const { error } = await supabase
      .from('email_logs')
      .insert({
        client_id: data.client_id,
        type: data.type,
        subject: data.subject,
        to_email: data.to_email,
        status: data.status,
        error_message: data.error_message,
        related_devis_id: data.related_devis_id,
        related_facture_id: data.related_facture_id,
        related_report_id: data.related_report_id
      });

    if (error) {
      console.error('Error logging email:', error);
    }
  }

  generateDevisEmail(clientName: string, devisNumero: string, pdfUrl: string): string {
    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: #2563eb; color: white; padding: 20px; text-align: center; }
          .content { background: #f9fafb; padding: 30px; }
          .button { background: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block; margin: 20px 0; }
          .footer { text-align: center; padding: 20px; color: #6b7280; font-size: 12px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>WebFitYou</h1>
          </div>
          <div class="content">
            <h2>Bonjour ${clientName},</h2>
            <p>Veuillez trouver ci-joint votre devis <strong>${devisNumero}</strong>.</p>
            <p>Nous restons à votre disposition pour toute question ou modification.</p>
            <a href="${pdfUrl}" class="button">Télécharger le devis</a>
            <p>Cordialement,<br>L'équipe WebFitYou</p>
          </div>
          <div class="footer">
            <p>Cet email a été envoyé automatiquement, merci de ne pas y répondre.</p>
          </div>
        </div>
      </body>
      </html>
    `;
  }

  generateFactureEmail(clientName: string, factureNumero: string, pdfUrl: string, montantTTC: number): string {
    const montantFormate = (montantTTC / 100).toLocaleString('fr-FR', {
      style: 'currency',
      currency: 'EUR'
    });

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: #2563eb; color: white; padding: 20px; text-align: center; }
          .content { background: #f9fafb; padding: 30px; }
          .amount { font-size: 24px; font-weight: bold; color: #2563eb; margin: 20px 0; }
          .button { background: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block; margin: 20px 0; }
          .footer { text-align: center; padding: 20px; color: #6b7280; font-size: 12px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>WebFitYou</h1>
          </div>
          <div class="content">
            <h2>Bonjour ${clientName},</h2>
            <p>Veuillez trouver ci-joint votre facture <strong>${factureNumero}</strong>.</p>
            <div class="amount">Montant TTC: ${montantFormate}</div>
            <p>Merci de procéder au règlement dans les délais indiqués sur la facture.</p>
            <a href="${pdfUrl}" class="button">Télécharger la facture</a>
            <p>Cordialement,<br>L'équipe WebFitYou</p>
          </div>
          <div class="footer">
            <p>Cet email a été envoyé automatiquement, merci de ne pas y répondre.</p>
          </div>
        </div>
      </body>
      </html>
    `;
  }

  generateRelanceEmail(clientName: string, factureNumero: string, montantTTC: number, joursRetard: number): string {
    const montantFormate = (montantTTC / 100).toLocaleString('fr-FR', {
      style: 'currency',
      currency: 'EUR'
    });

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: #dc2626; color: white; padding: 20px; text-align: center; }
          .content { background: #f9fafb; padding: 30px; }
          .warning { background: #fef3c7; border-left: 4px solid #f59e0b; padding: 15px; margin: 20px 0; }
          .amount { font-size: 24px; font-weight: bold; color: #dc2626; margin: 20px 0; }
          .footer { text-align: center; padding: 20px; color: #6b7280; font-size: 12px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>Relance de paiement</h1>
          </div>
          <div class="content">
            <h2>Bonjour ${clientName},</h2>
            <div class="warning">
              <strong>Rappel:</strong> La facture ${factureNumero} est en retard de ${joursRetard} jour(s).
            </div>
            <div class="amount">Montant TTC: ${montantFormate}</div>
            <p>Nous vous remercions de bien vouloir procéder au règlement de cette facture dans les plus brefs délais.</p>
            <p>Si vous avez déjà effectué le paiement, merci de ne pas tenir compte de ce message.</p>
            <p>Pour toute question, n'hésitez pas à nous contacter.</p>
            <p>Cordialement,<br>L'équipe WebFitYou</p>
          </div>
          <div class="footer">
            <p>Cet email a été envoyé automatiquement, merci de ne pas y répondre.</p>
          </div>
        </div>
      </body>
      </html>
    `;
  }

  generateSeoReportEmail(clientName: string, periode: string, pdfUrl: string): string {
    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: #10b981; color: white; padding: 20px; text-align: center; }
          .content { background: #f9fafb; padding: 30px; }
          .button { background: #10b981; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block; margin: 20px 0; }
          .footer { text-align: center; padding: 20px; color: #6b7280; font-size: 12px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>Rapport SEO - WebFitYou</h1>
          </div>
          <div class="content">
            <h2>Bonjour ${clientName},</h2>
            <p>Votre rapport SEO pour la période <strong>${periode}</strong> est disponible.</p>
            <p>Ce rapport contient l'analyse détaillée de vos performances SEO, incluant le trafic organique, les positions, et les recommandations d'optimisation.</p>
            <a href="${pdfUrl}" class="button">Télécharger le rapport</a>
            <p>N'hésitez pas à nous contacter pour discuter de ces résultats.</p>
            <p>Cordialement,<br>L'équipe WebFitYou</p>
          </div>
          <div class="footer">
            <p>Cet email a été envoyé automatiquement, merci de ne pas y répondre.</p>
          </div>
        </div>
      </body>
      </html>
    `;
  }
}

export const emailService = new EmailService();
