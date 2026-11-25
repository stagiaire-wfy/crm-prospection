// @ts-nocheck -- code importé de Crm-wfy, typage à nettoyer progressivement
import { supabase } from '../lib/supabase';

export interface UpdateUserProfileData {
  prenom?: string;
  nom?: string;
}

export const userService = {
  async updateProfile(userId: string, data: UpdateUserProfileData) {
    const { data: updatedProfile, error } = await supabase
      .from('users_internal')
      .update({
        ...data,
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId)
      .select()
      .single();

    if (error) throw error;
    return updatedProfile;
  },

  async getActiveSessions() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return [];

    const { data, error } = await supabase.auth.admin.listUserSessions();

    if (error) {
      const { data: session } = await supabase.auth.getSession();
      if (session.session) {
        return [{
          id: session.session.access_token.substring(0, 20),
          created_at: new Date().toISOString(),
          user_agent: navigator.userAgent,
          ip: 'Current session',
          last_active: new Date().toISOString(),
        }];
      }
      return [];
    }

    return data || [];
  },
};
