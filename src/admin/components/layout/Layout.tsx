import React from 'react';

// La navigation est portée par AdminModule : ce Layout n'est conservé que pour la compatibilité des pages.
export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => <>{children}</>;
