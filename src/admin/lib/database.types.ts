export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      users_internal: {
        Row: {
          id: string
          email: string
          role: 'admin' | 'assistant'
          prenom: string | null
          nom: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id: string
          email: string
          role?: 'admin' | 'assistant'
          prenom?: string | null
          nom?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          email?: string
          role?: 'admin' | 'assistant'
          prenom?: string | null
          nom?: string | null
          created_at?: string
          updated_at?: string
        }
      }
      clients: {
        Row: {
          id: string
          prenom: string
          nom: string
          entreprise: string | null
          adresse: string | null
          code_postal: string | null
          ville: string | null
          pays: string
          email: string
          telephone: string | null
          siret: string | null
          url_site: string | null
          statut: 'prospect' | 'en_negociation' | 'client' | 'resilie'
          notes_internes: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          prenom: string
          nom: string
          entreprise?: string | null
          adresse?: string | null
          code_postal?: string | null
          ville?: string | null
          pays?: string
          email: string
          telephone?: string | null
          siret?: string | null
          url_site?: string | null
          statut?: 'prospect' | 'en_negociation' | 'client' | 'resilie'
          notes_internes?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          prenom?: string
          nom?: string
          entreprise?: string | null
          adresse?: string | null
          code_postal?: string | null
          ville?: string | null
          pays?: string
          email?: string
          telephone?: string | null
          siret?: string | null
          url_site?: string | null
          statut?: 'prospect' | 'en_negociation' | 'client' | 'resilie'
          notes_internes?: string | null
          created_at?: string
          updated_at?: string
        }
      }
      client_files: {
        Row: {
          id: string
          client_id: string
          type: 'autre' | 'devis_non_signe' | 'devis_signe' | 'contrat' | 'specs' | 'cahier_charges'
          file_name: string
          file_url: string
          file_size: number | null
          uploaded_by_user_id: string | null
          uploaded_at: string
        }
        Insert: {
          id?: string
          client_id: string
          type?: 'autre' | 'devis_non_signe' | 'devis_signe' | 'contrat' | 'specs' | 'cahier_charges'
          file_name: string
          file_url: string
          file_size?: number | null
          uploaded_by_user_id?: string | null
          uploaded_at?: string
        }
        Update: {
          id?: string
          client_id?: string
          type?: 'autre' | 'devis_non_signe' | 'devis_signe' | 'contrat' | 'specs' | 'cahier_charges'
          file_name?: string
          file_url?: string
          file_size?: number | null
          uploaded_by_user_id?: string | null
          uploaded_at?: string
        }
      }
      cahiers_des_charges: {
        Row: {
          id: string
          client_id: string
          titre: string
          contenu: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          client_id: string
          titre: string
          contenu?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          client_id?: string
          titre?: string
          contenu?: string | null
          created_at?: string
          updated_at?: string
        }
      }
      client_todos: {
        Row: {
          id: string
          client_id: string
          titre: string
          description: string | null
          statut: 'a_faire' | 'en_cours' | 'termine'
          created_by_user_id: string | null
          created_at: string
          completed_at: string | null
          updated_at: string
        }
        Insert: {
          id?: string
          client_id: string
          titre: string
          description?: string | null
          statut?: 'a_faire' | 'en_cours' | 'termine'
          created_by_user_id?: string | null
          created_at?: string
          completed_at?: string | null
          updated_at?: string
        }
        Update: {
          id?: string
          client_id?: string
          titre?: string
          description?: string | null
          statut?: 'a_faire' | 'en_cours' | 'termine'
          created_by_user_id?: string | null
          created_at?: string
          completed_at?: string | null
          updated_at?: string
        }
      }
      produits: {
        Row: {
          id: string
          nom: string
          type: 'setup' | 'abonnement'
          prix_ht: number
          description: string | null
          actif: boolean
          plan_code: string | null
          tva_pourcent: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          nom: string
          type: 'setup' | 'abonnement'
          prix_ht?: number
          description?: string | null
          actif?: boolean
          plan_code?: string | null
          tva_pourcent?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          nom?: string
          type?: 'setup' | 'abonnement'
          prix_ht?: number
          description?: string | null
          actif?: boolean
          plan_code?: string | null
          tva_pourcent?: number
          created_at?: string
          updated_at?: string
        }
      }
      devis: {
        Row: {
          id: string
          client_id: string
          numero: string
          date_emission: string
          date_validite: string | null
          statut: 'brouillon' | 'envoye' | 'accepte' | 'refuse' | 'expire'
          total_ht: number
          tva_pourcent: number
          total_ttc: number
          pdf_url: string | null
          signed_file_url: string | null
          created_by_user_id: string | null
          accepted_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          client_id: string
          numero?: string
          date_emission?: string
          date_validite?: string | null
          statut?: 'brouillon' | 'envoye' | 'accepte' | 'refuse' | 'expire'
          total_ht?: number
          tva_pourcent?: number
          total_ttc?: number
          pdf_url?: string | null
          signed_file_url?: string | null
          created_by_user_id?: string | null
          accepted_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          client_id?: string
          numero?: string
          date_emission?: string
          date_validite?: string | null
          statut?: 'brouillon' | 'envoye' | 'accepte' | 'refuse' | 'expire'
          total_ht?: number
          tva_pourcent?: number
          total_ttc?: number
          pdf_url?: string | null
          signed_file_url?: string | null
          created_by_user_id?: string | null
          accepted_at?: string | null
          created_at?: string
          updated_at?: string
        }
      }
      devis_lignes: {
        Row: {
          id: string
          devis_id: string
          produit_id: string | null
          description: string
          quantite: number
          prix_unitaire_ht: number
          montant_ht: number
          ordre: number
        }
        Insert: {
          id?: string
          devis_id: string
          produit_id?: string | null
          description: string
          quantite?: number
          prix_unitaire_ht?: number
          montant_ht?: number
          ordre?: number
        }
        Update: {
          id?: string
          devis_id?: string
          produit_id?: string | null
          description?: string
          quantite?: number
          prix_unitaire_ht?: number
          montant_ht?: number
          ordre?: number
        }
      }
      factures: {
        Row: {
          id: string
          client_id: string
          numero: string
          date_emission: string
          date_echeance: string
          statut: 'brouillon' | 'envoyee' | 'payee' | 'en_retard' | 'annulee'
          total_ht: number
          tva_pourcent: number
          total_ttc: number
          pdf_url: string | null
          related_devis_id: string | null
          stripe_invoice_id: string | null
          created_by_user_id: string | null
          paid_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          client_id: string
          numero?: string
          date_emission?: string
          date_echeance: string
          statut?: 'brouillon' | 'envoyee' | 'payee' | 'en_retard' | 'annulee'
          total_ht?: number
          tva_pourcent?: number
          total_ttc?: number
          pdf_url?: string | null
          related_devis_id?: string | null
          stripe_invoice_id?: string | null
          created_by_user_id?: string | null
          paid_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          client_id?: string
          numero?: string
          date_emission?: string
          date_echeance?: string
          statut?: 'brouillon' | 'envoyee' | 'payee' | 'en_retard' | 'annulee'
          total_ht?: number
          tva_pourcent?: number
          total_ttc?: number
          pdf_url?: string | null
          related_devis_id?: string | null
          stripe_invoice_id?: string | null
          created_by_user_id?: string | null
          paid_at?: string | null
          created_at?: string
          updated_at?: string
        }
      }
      factures_lignes: {
        Row: {
          id: string
          facture_id: string
          produit_id: string | null
          description: string
          quantite: number
          prix_unitaire_ht: number
          montant_ht: number
          ordre: number
        }
        Insert: {
          id?: string
          facture_id: string
          produit_id?: string | null
          description: string
          quantite?: number
          prix_unitaire_ht?: number
          montant_ht?: number
          ordre?: number
        }
        Update: {
          id?: string
          facture_id?: string
          produit_id?: string | null
          description?: string
          quantite?: number
          prix_unitaire_ht?: number
          montant_ht?: number
          ordre?: number
        }
      }
      abonnements: {
        Row: {
          id: string
          client_id: string
          produit_id: string
          montant_ht: number
          date_debut: string
          date_fin: string | null
          statut: 'actif' | 'suspendu' | 'resilie'
          stripe_subscription_id: string | null
          notes: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          client_id: string
          produit_id: string
          montant_ht: number
          date_debut: string
          date_fin?: string | null
          statut?: 'actif' | 'suspendu' | 'resilie'
          stripe_subscription_id?: string | null
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          client_id?: string
          produit_id?: string
          montant_ht?: number
          date_debut?: string
          date_fin?: string | null
          statut?: 'actif' | 'suspendu' | 'resilie'
          stripe_subscription_id?: string | null
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
      }
      seo_metrics: {
        Row: {
          id: string
          client_id: string
          date: string
          source: 'manuel' | 'gsc' | 'ga4' | 'autre'
          trafic_organique: number
          impressions: number
          clics: number
          position_moyenne: number | null
          pages_indexees: number | null
          backlinks: number | null
          notes: string | null
          created_at: string
        }
        Insert: {
          id?: string
          client_id: string
          date: string
          source?: 'manuel' | 'gsc' | 'ga4' | 'autre'
          trafic_organique?: number
          impressions?: number
          clics?: number
          position_moyenne?: number | null
          pages_indexees?: number | null
          backlinks?: number | null
          notes?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          client_id?: string
          date?: string
          source?: 'manuel' | 'gsc' | 'ga4' | 'autre'
          trafic_organique?: number
          impressions?: number
          clics?: number
          position_moyenne?: number | null
          pages_indexees?: number | null
          backlinks?: number | null
          notes?: string | null
          created_at?: string
        }
      }
      seo_reports: {
        Row: {
          id: string
          client_id: string
          periode_debut: string
          periode_fin: string
          generated_pdf_url: string | null
          created_at: string
        }
        Insert: {
          id?: string
          client_id: string
          periode_debut: string
          periode_fin: string
          generated_pdf_url?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          client_id?: string
          periode_debut?: string
          periode_fin?: string
          generated_pdf_url?: string | null
          created_at?: string
        }
      }
      social_metrics: {
        Row: {
          id: string
          client_id: string
          date: string
          reseau: 'instagram' | 'facebook' | 'linkedin' | 'autre'
          nombre_posts: number
          nombre_visuels_fournis: number
          nombre_articles_blog_publies: number
          notes: string | null
          source: 'manuel' | 'api'
          created_at: string
        }
        Insert: {
          id?: string
          client_id: string
          date: string
          reseau: 'instagram' | 'facebook' | 'linkedin' | 'autre'
          nombre_posts?: number
          nombre_visuels_fournis?: number
          nombre_articles_blog_publies?: number
          notes?: string | null
          source?: 'manuel' | 'api'
          created_at?: string
        }
        Update: {
          id?: string
          client_id?: string
          date?: string
          reseau?: 'instagram' | 'facebook' | 'linkedin' | 'autre'
          nombre_posts?: number
          nombre_visuels_fournis?: number
          nombre_articles_blog_publies?: number
          notes?: string | null
          source?: 'manuel' | 'api'
          created_at?: string
        }
      }
      editorial_calendar_items: {
        Row: {
          id: string
          client_id: string
          date_publication_prevue: string
          reseau: 'instagram' | 'facebook' | 'linkedin' | 'autre'
          type_contenu: 'article_blog' | 'post_reseau' | 'reel' | 'carrousel' | 'autre'
          titre_idee: string
          contenu_bref: string | null
          statut: 'planifie' | 'en_redaction' | 'publie'
          published_at: string | null
          generated_by_ai: boolean
          notes: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          client_id: string
          date_publication_prevue: string
          reseau: 'instagram' | 'facebook' | 'linkedin' | 'autre'
          type_contenu: 'article_blog' | 'post_reseau' | 'reel' | 'carrousel' | 'autre'
          titre_idee: string
          contenu_bref?: string | null
          statut?: 'planifie' | 'en_redaction' | 'publie'
          published_at?: string | null
          generated_by_ai?: boolean
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          client_id?: string
          date_publication_prevue?: string
          reseau?: 'instagram' | 'facebook' | 'linkedin' | 'autre'
          type_contenu?: 'article_blog' | 'post_reseau' | 'reel' | 'carrousel' | 'autre'
          titre_idee?: string
          contenu_bref?: string | null
          statut?: 'planifie' | 'en_redaction' | 'publie'
          published_at?: string | null
          generated_by_ai?: boolean
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
      }
      client_credentials: {
        Row: {
          id: string
          client_id: string
          nom: string
          type: string
          valeur: string
          notes: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          client_id: string
          nom: string
          type?: string
          valeur: string
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          client_id?: string
          nom?: string
          type?: string
          valeur?: string
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
      }
      email_logs: {
        Row: {
          id: string
          client_id: string | null
          type: 'devis' | 'facture' | 'relance' | 'rapport_seo' | 'autre'
          subject: string
          to_email: string
          status: 'envoye' | 'erreur'
          error_message: string | null
          related_devis_id: string | null
          related_facture_id: string | null
          related_report_id: string | null
          sent_at: string
        }
        Insert: {
          id?: string
          client_id?: string | null
          type: 'devis' | 'facture' | 'relance' | 'rapport_seo' | 'autre'
          subject: string
          to_email: string
          status: 'envoye' | 'erreur'
          error_message?: string | null
          related_devis_id?: string | null
          related_facture_id?: string | null
          related_report_id?: string | null
          sent_at?: string
        }
        Update: {
          id?: string
          client_id?: string | null
          type?: 'devis' | 'facture' | 'relance' | 'rapport_seo' | 'autre'
          subject?: string
          to_email?: string
          status?: 'envoye' | 'erreur'
          error_message?: string | null
          related_devis_id?: string | null
          related_facture_id?: string | null
          related_report_id?: string | null
          sent_at?: string
        }
      }
    }
  }
}
