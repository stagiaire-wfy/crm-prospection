import React, { createContext, useContext, useMemo } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import type { Profile } from '../../types/database';

// Adaptateur : la gestion administrative réutilise la session et le profil du CRM de prospection.
type AdminProfile = {
  id: string;
  email: string;
  role: 'admin' | 'assistant';
  prenom: string | null;
  nom: string | null;
};

interface AuthContextType {
  user: User | null;
  profile: AdminProfile | null;
  loading: boolean;
  signOut: () => Promise<void>;
  isAdmin: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AdminAuthProvider: React.FC<{ profile: Profile | null; children: React.ReactNode }> = ({ profile, children }) => {
  const value = useMemo<AuthContextType>(() => {
    const [prenom, ...rest] = (profile?.full_name || '').split(' ');
    const user = profile ? ({ id: profile.id, email: profile.email } as User) : null;
    return {
      user,
      profile: profile
        ? { id: profile.id, email: profile.email, role: profile.role === 'admin' ? 'admin' : 'assistant', prenom: prenom || null, nom: rest.join(' ') || null }
        : null,
      loading: false,
      signOut: async () => { await supabase.auth.signOut(); },
      isAdmin: profile?.role === 'admin',
    };
  }, [profile]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AdminAuthProvider');
  return context;
};
