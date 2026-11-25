import { createContext, ReactNode, useContext, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { Brand, Profile } from '../types/database';

const WEBFITYOU: Brand = {
  id: '11111111-1111-4111-8111-111111111111',
  code: 'webfityou',
  name: 'WebFitYou',
  logo_url: '/brand/webfityou-symbol.png',
  accent_color: '#2563eb',
  email_provider: 'gmail',
  from_name: 'WebFitYou',
  from_email: 'contact@webfityou.com',
  reply_to: 'contact@webfityou.com',
  unsubscribe_email: 'contact@webfityou.com',
};

type BrandContextValue = {
  brand: Brand;
  brands: Brand[];
  switching: boolean;
  switchBrand: (code: string) => Promise<void>;
};

const BrandContext = createContext<BrandContextValue>({
  brand: WEBFITYOU,
  brands: [WEBFITYOU],
  switching: false,
  switchBrand: async () => undefined,
});

export function BrandProvider({ profile, children }: { profile: Profile | null; children: ReactNode }) {
  const [brands, setBrands] = useState<Brand[]>([WEBFITYOU]);
  const [activeBrandId, setActiveBrandId] = useState(profile?.active_brand_id || WEBFITYOU.id);
  const [switching, setSwitching] = useState(false);

  useEffect(() => {
    if (!profile) return;
    let cancelled = false;
    Promise.all([
      supabase.rpc('current_brand_id'),
      supabase.from('brands').select('id, code, name, logo_url, accent_color, email_provider, from_name, from_email, reply_to, unsubscribe_email').order('name'),
    ]).then(([activeBrandResult, brandsResult]) => {
      if (cancelled) return;
      const freshActiveBrandId = typeof activeBrandResult.data === 'string' ? activeBrandResult.data : profile.active_brand_id;
      setActiveBrandId(freshActiveBrandId);
      if (!brandsResult.error && brandsResult.data?.length) setBrands(brandsResult.data as Brand[]);
    });
    return () => { cancelled = true; };
  }, [profile]);

  const brand = useMemo(() => {
    const found = brands.find(item => item.id === activeBrandId) || brands.find(item => item.id === profile?.active_brand_id) || brands[0] || WEBFITYOU;
    // Le logo officiel de WebFitYou est embarqué dans l'application, quelle que soit l'URL enregistrée en base.
    if (found.code === 'webfityou') return { ...found, logo_url: WEBFITYOU.logo_url };
    // Logo officiel d'Epiderme AI embarqué dans l'application.
    if (found.code === 'epiderme-ai' || found.code === 'epiderme' || /epiderme/i.test(found.name)) return { ...found, logo_url: '/brand/epiderme-symbol.png' };
    return found;
  }, [activeBrandId, brands, profile?.active_brand_id]);

  // Onglet du navigateur : icône et titre de la marque active.
  useEffect(() => {
    const isEpiderme = brand.logo_url === '/brand/epiderme-symbol.png';
    const href = isEpiderme ? '/brand/epiderme-favicon.png' : '/brand/favicon.png';
    let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!link) { link = document.createElement('link'); link.rel = 'icon'; document.head.appendChild(link); }
    link.type = 'image/png';
    link.href = href;
    document.title = `${brand.name} CRM`;
  }, [brand]);

  const switchBrand = async (code: string) => {
    if (code === brand.code || switching) return;
    setSwitching(true);
    const { data, error } = await supabase.rpc('switch_active_brand', { p_brand_code: code });
    if (error) {
      setSwitching(false);
      throw error;
    }
    if (data?.id) setActiveBrandId(data.id);
    // Recharge toutes les vues afin qu'aucun etat de l'espace precedent ne subsiste.
    window.location.reload();
  };

  return (
    <BrandContext.Provider value={{ brand, brands, switching, switchBrand }}>
      {children}
    </BrandContext.Provider>
  );
}

export const useBrand = () => useContext(BrandContext);
