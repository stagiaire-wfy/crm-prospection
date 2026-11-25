// @ts-nocheck -- code importé de Crm-wfy, typage à nettoyer progressivement
import { supabase } from '../lib/supabase';

export interface CompanySettings {
  id: string;
  company_name: string;
  siret: string;
  address: string;
  postal_code: string;
  city: string;
  phone: string;
  email: string;
  currency: string;
  language: string;
  timezone: string;
  date_format: string;
  invoice_number_format: string;
  quote_number_format: string;
  default_vat: number;
  payment_delay_days: number;
  terms_conditions: string;
  created_at: string;
  updated_at: string;
}

export interface UpdateCompanySettingsData {
  company_name?: string;
  siret?: string;
  address?: string;
  postal_code?: string;
  city?: string;
  phone?: string;
  email?: string;
  currency?: string;
  language?: string;
  timezone?: string;
  date_format?: string;
  invoice_number_format?: string;
  quote_number_format?: string;
  default_vat?: number;
  payment_delay_days?: number;
  terms_conditions?: string;
}

export const companyService = {
  async getSettings(): Promise<CompanySettings | null> {
    const { data, error } = await supabase
      .from('company_settings')
      .select('*')
      .maybeSingle();

    if (error) throw error;
    return data;
  },

  async updateSettings(id: string, data: UpdateCompanySettingsData): Promise<CompanySettings> {
    const { data: updatedSettings, error } = await supabase
      .from('company_settings')
      .update({
        ...data,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return updatedSettings;
  },
};
