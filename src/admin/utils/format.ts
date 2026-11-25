// @ts-nocheck -- code importé de Crm-wfy, typage à nettoyer progressivement
export const formatCurrency = (amountInCents: number): string => {
  return (amountInCents / 100).toLocaleString('fr-FR', {
    style: 'currency',
    currency: 'EUR',
  });
};

export const formatDate = (date: string | Date): string => {
  const dateObj = typeof date === 'string' ? new Date(date) : date;
  return dateObj.toLocaleDateString('fr-FR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
};

export const formatDateShort = (date: string | Date): string => {
  const dateObj = typeof date === 'string' ? new Date(date) : date;
  return dateObj.toLocaleDateString('fr-FR');
};

export const formatDateTime = (date: string | Date): string => {
  const dateObj = typeof date === 'string' ? new Date(date) : date;
  return dateObj.toLocaleString('fr-FR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export const calculateDaysBetween = (date1: Date, date2: Date): number => {
  const diffTime = Math.abs(date2.getTime() - date1.getTime());
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  return diffDays;
};

export const getClientStatusLabel = (
  status: 'prospect' | 'en_negociation' | 'client' | 'resilie'
): string => {
  const labels = {
    prospect: 'Prospect',
    en_negociation: 'En négociation',
    client: 'Client',
    resilie: 'Résilié',
  };
  return labels[status];
};

export const getClientStatusColor = (
  status: 'prospect' | 'en_negociation' | 'client' | 'resilie'
): 'default' | 'warning' | 'success' | 'danger' => {
  const colors = {
    prospect: 'default' as const,
    en_negociation: 'warning' as const,
    client: 'success' as const,
    resilie: 'danger' as const,
  };
  return colors[status];
};

export const getDevisStatusLabel = (
  status: 'brouillon' | 'envoye' | 'accepte' | 'refuse' | 'expire'
): string => {
  const labels = {
    brouillon: 'Brouillon',
    envoye: 'Envoyé',
    accepte: 'Accepté',
    refuse: 'Refusé',
    expire: 'Expiré',
  };
  return labels[status];
};

export const getDevisStatusColor = (
  status: 'brouillon' | 'envoye' | 'accepte' | 'refuse' | 'expire'
): 'default' | 'info' | 'success' | 'danger' | 'warning' => {
  const colors = {
    brouillon: 'default' as const,
    envoye: 'info' as const,
    accepte: 'success' as const,
    refuse: 'danger' as const,
    expire: 'warning' as const,
  };
  return colors[status];
};

export const getFactureStatusLabel = (
  status: 'brouillon' | 'envoyee' | 'payee' | 'en_retard' | 'annulee'
): string => {
  const labels = {
    brouillon: 'Brouillon',
    envoyee: 'Envoyée',
    payee: 'Payée',
    en_retard: 'En retard',
    annulee: 'Annulée',
  };
  return labels[status];
};

export const getFactureStatusColor = (
  status: 'brouillon' | 'envoyee' | 'payee' | 'en_retard' | 'annulee'
): 'default' | 'info' | 'success' | 'danger' | 'warning' => {
  const colors = {
    brouillon: 'default' as const,
    envoyee: 'info' as const,
    payee: 'success' as const,
    en_retard: 'danger' as const,
    annulee: 'warning' as const,
  };
  return colors[status];
};

export const getAbonnementStatusLabel = (
  status: 'actif' | 'suspendu' | 'resilie'
): string => {
  const labels = {
    actif: 'Actif',
    suspendu: 'Suspendu',
    resilie: 'Résilié',
  };
  return labels[status];
};

export const getAbonnementStatusColor = (
  status: 'actif' | 'suspendu' | 'resilie'
): 'success' | 'warning' | 'danger' => {
  const colors = {
    actif: 'success' as const,
    suspendu: 'warning' as const,
    resilie: 'danger' as const,
  };
  return colors[status];
};

// Mise en forme uniforme des identités : « Prénom » (majuscule initiale) et « NOM » (tout en majuscules).
export const formatPrenom = (value?: string | null): string =>
  (value ?? '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('fr-FR')
    .replace(/(^|[\s'’-])(\p{L})/gu, (_m, sep: string, letter: string) => sep + letter.toLocaleUpperCase('fr-FR'));

export const formatNom = (value?: string | null): string =>
  (value ?? '').trim().replace(/\s+/g, ' ').toLocaleUpperCase('fr-FR');
