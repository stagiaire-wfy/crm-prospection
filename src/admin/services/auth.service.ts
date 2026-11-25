// @ts-nocheck -- code importé de Crm-wfy, typage à nettoyer progressivement
import { supabase } from '../lib/supabase';

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface SignUpData extends LoginCredentials {
  prenom?: string;
  nom?: string;
  role?: 'admin' | 'assistant';
}

export const authService = {
  async signIn(credentials: LoginCredentials) {
    const { data, error } = await supabase.auth.signInWithPassword(credentials);

    if (error) throw error;

    if (data.user) {
      const { data: userData, error: userError } = await supabase
        .from('users_internal')
        .select('*')
        .eq('id', data.user.id)
        .maybeSingle();

      if (userError) throw userError;

      return { user: data.user, profile: userData };
    }

    return { user: data.user, profile: null };
  },

  async signOut() {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  },

  async resetPassword(email: string) {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });

    if (error) throw error;
  },

  async updatePassword(newPassword: string) {
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw error;
  },

  async getCurrentUser() {
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) return null;

    const { data: profile } = await supabase
      .from('users_internal')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    return { user, profile };
  },

  onAuthStateChange(callback: (user: any, profile: any) => void) {
    return supabase.auth.onAuthStateChange((event, session) => {
      (async () => {
        if (session?.user) {
          const { data: profile } = await supabase
            .from('users_internal')
            .select('*')
            .eq('id', session.user.id)
            .maybeSingle();

          callback(session.user, profile);
        } else {
          callback(null, null);
        }
      })();
    });
  }
};
