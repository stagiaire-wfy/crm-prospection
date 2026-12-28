import {
  LayoutDashboard, Users, MapPinned, MessagesSquare, ListChecks, CalendarDays, PhoneCall, Mail, Clock, BarChart3,
  Building2, Receipt, Repeat, FileSignature, FileText, Send, Settings, TrendingUp, BellRing, KeyRound, Mic, Share2,
  CalendarRange, Globe, Megaphone, Search, Filter, Workflow, Briefcase, Landmark, Rocket, UserRoundCheck, Wallet,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

// Les pages « adm:… » sont rendues par le module de gestion administrative (src/admin).
export const ADMIN_PREFIX = 'adm:';

export type NavItem = { id: string; label: string; icon: LucideIcon; adminOnly?: boolean };
export type NavGroup = { label?: string; tint: string; items: NavItem[] };
export type SpaceId = 'webfityou' | 'clients' | 'gestion';
export type Space = { id: SpaceId; label: string; hint: string; icon: LucideIcon; adminOnly?: boolean; groups: NavGroup[] };
export type NavSection = { key: string; label: string; items: NavItem[]; adminOnly?: boolean; tint: string };

export const HOME: NavItem = { id: 'dashboard', label: 'Tableau de bord', icon: LayoutDashboard };

// Trois espaces : WebFitYou (votre entreprise), Clients (relation et travail pour eux), Gestion (administratif).
export const spaces: Space[] = [
  {
    id: 'webfityou', label: 'WebFitYou', hint: 'Votre entreprise : trouver des clients et les suivre', icon: Rocket,
    groups: [
      { label: 'Prospection', tint: 'text-blue-500', items: [
        { id: 'suivi', label: 'Zones de prospection', icon: MapPinned },
        { id: 'contacts', label: 'Contacts', icon: Users },
        { id: 'programmation-appels', label: "File d'appels", icon: PhoneCall },
        { id: 'templates', label: 'Emailing', icon: Mail },
      ] },
      { label: 'Suivi', tint: 'text-indigo-500', items: [
        { id: 'taches', label: 'Tâches', icon: ListChecks },
        { id: 'relances', label: 'Relances', icon: BellRing },
        { id: 'agenda', label: 'Agenda', icon: CalendarDays },
        { id: 'interactions', label: 'Échanges', icon: MessagesSquare },
      ] },
      { label: 'Croissance', tint: 'text-orange-500', items: [
        { id: 'growth-acquisition', label: 'Acquisition', icon: Filter, adminOnly: true },
        { id: 'growth-seo-geo', label: 'SEO & GEO', icon: Search, adminOnly: true },
        { id: 'growth-ads', label: 'Publicité', icon: Megaphone, adminOnly: true },
        { id: 'growth-social', label: 'Réseaux sociaux', icon: Share2, adminOnly: true },
        { id: 'growth-editorial', label: 'Calendrier éditorial', icon: CalendarRange, adminOnly: true },
        { id: 'growth-automation', label: 'Automatisation', icon: Workflow, adminOnly: true },
      ] },
      { label: 'Équipe', tint: 'text-slate-500', items: [
        { id: 'pointage', label: 'Pointage', icon: Clock },
        { id: 'rapport', label: 'Rapports & KPI', icon: BarChart3 },
        { id: 'entretiens', label: 'Entretiens', icon: Mic, adminOnly: true },
      ] },
    ],
  },
  {
    id: 'clients', label: 'Clients', hint: 'Vos clients : fiches, sites, SEO, réseaux et contenus', icon: UserRoundCheck, adminOnly: true,
    groups: [
      { tint: 'text-violet-500', items: [
        { id: 'adm:/clients', label: 'Tous les clients', icon: Building2 },
      ] },
      { label: 'Suivi des prestations', tint: 'text-cyan-600', items: [
        { id: 'growth-sites', label: 'Sites clients', icon: Globe },
        { id: 'adm:/seo', label: 'SEO clients', icon: TrendingUp },
        { id: 'adm:/geo', label: 'GEO clients', icon: Search },
        { id: 'adm:/rapports-clients', label: 'Rapports mensuels', icon: BarChart3 },
        { id: 'adm:/social', label: 'Réseaux clients', icon: Share2 },
        { id: 'adm:/calendrier', label: 'Calendrier éditorial', icon: CalendarRange },
      ] },
      { label: 'Emailing clients', tint: 'text-blue-500', items: [
        { id: 'adm:/templates-email', label: 'Modèles d\'email', icon: Mail },
        { id: 'adm:/campagnes-email', label: 'Campagnes', icon: Send },
        { id: 'adm:/emails-recurrents', label: 'Emails récurrents', icon: Repeat },
      ] },
    ],
  },
  {
    id: 'gestion', label: 'Gestion', hint: 'Finances, contrats et facturation par entreprise', icon: Landmark, adminOnly: true,
    groups: [
      { label: 'Pilotage', tint: 'text-emerald-600', items: [
        { id: 'adm:/finance', label: 'Finances & TVA', icon: Landmark },
        { id: 'adm:/suivi', label: 'Encaissements & relances', icon: BellRing },
      ] },
      { label: 'Facturation', tint: 'text-amber-600', items: [
        { id: 'adm:/devis', label: 'Devis', icon: FileText },
        { id: 'adm:/contrats', label: 'Contrats', icon: FileSignature },
        { id: 'adm:/factures', label: 'Factures', icon: Receipt },
        { id: 'adm:/abonnements', label: 'Abonnements', icon: Repeat },
      ] },
      { label: 'Administration', tint: 'text-slate-500', items: [
        { id: 'adm:/depenses', label: 'Dépenses', icon: Wallet },
        { id: 'adm:/codes', label: 'Codes & accès', icon: KeyRound },
        { id: 'parametres:societe', label: 'Société & facturation', icon: Briefcase },
      ] },
    ],
  },
];

export const bottomItems: NavItem[] = [{ id: 'parametres', label: 'Paramètres', icon: Settings }];

// Vue à plat (utilisée par la recherche, les paramètres d'accueil et les titres de page).
export const navSections: NavSection[] = [
  { key: 'home', label: '', tint: 'text-slate-500', items: [HOME] },
  ...spaces.flatMap(sp => sp.groups.map((g, i) => ({ key: `${sp.id}-${i}`, label: g.label ?? sp.label, tint: g.tint, adminOnly: sp.adminOnly, items: g.items }))),
];

const allItems = () => [HOME, ...spaces.flatMap(s => s.groups.flatMap(g => g.items)), ...bottomItems];
const match = (id: string) => allItems().find(i => i.id === id) ?? allItems().find(i => id.startsWith(i.id + '/'));

export const pageTitle = (id: string): string => match(id)?.label ?? (id === 'administration' ? 'Paramètres' : id === 'contact-detail' ? 'Fiche contact' : '');

// Espace auquel appartient une page (affiché avant le titre dans la barre du haut).
export const spaceOf = (id: string): Space | null => {
  const key = id === 'contact-detail' ? 'contacts' : id;
  return spaces.find(s => s.groups.some(g => g.items.some(i => i.id === key || key.startsWith(i.id + '/')))) ?? null;
};
export const sectionOf = (id: string): string => spaceOf(id)?.label ?? '';
