import { useEffect, useState, type ReactNode } from 'react';
import { Bot, Building2, Check, Copy, Layers, LayoutGrid, Mail, Plug, RotateCcw, ScanSearch, Target, User, Users, Zap, type LucideIcon } from 'lucide-react';
import { supabase } from '../lib/supabase';
import PageHeader from '../ui/PageHeader';
import InfoTip from '../ui/InfoTip';
import { useBrand } from '../contexts/BrandContext';
import { roleLabel } from '../contexts/PermissionsContext';
import { TIMEZONE_OPTIONS } from '../lib/timezone';
import type { Profile } from '../types/database';
import Parametres from './Parametres';
import Administration from './Administration';
import AdminModule from '../admin/AdminModule';
import { navSections } from '../navigation';

type Section = 'profil' | 'objectifs' | 'preferences' | 'ia' | 'espace' | 'equipe' | 'affectations' | 'doublons' | 'pilotage' | 'sequences' | 'integrations' | 'societe';
type Group = { label: string; info?: string; adminOnly?: boolean; items: { id: Section; label: string; icon: LucideIcon }[] };

const GROUPS: Group[] = [
  { label: 'Compte', info: "Réglages qui ne concernent que vous.", items: [{ id: 'profil', label: 'Profil', icon: User }, { id: 'objectifs', label: 'Objectifs du jour', icon: Target }, { id: 'preferences', label: 'Affichage', icon: LayoutGrid }] },
  { label: 'Espace', info: "Réglages de la marque active (emails, IA).", items: [{ id: 'ia', label: 'Intelligence artificielle', icon: Bot }, { id: 'espace', label: 'Expéditeur email', icon: Mail }] },
  { label: 'Équipe', info: "Gérez les accès et le travail de votre équipe. Réservé aux administrateurs.", adminOnly: true, items: [{ id: 'equipe', label: 'Utilisateurs', icon: Users }, { id: 'affectations', label: 'Affectations', icon: Layers }, { id: 'doublons', label: 'Doublons', icon: ScanSearch }, { id: 'pilotage', label: 'Rapports individuels', icon: Target }] },
  { label: 'Automatisation', info: "Suivi des envois automatiques et connexions à des outils externes. Réservé aux administrateurs.", adminOnly: true, items: [{ id: 'sequences', label: 'Suivi des séquences', icon: Zap }, { id: 'integrations', label: 'Intégrations & agents', icon: Plug }] },
  { label: 'Entreprise', info: "Informations légales et de facturation de votre société. Réservé aux administrateurs.", adminOnly: true, items: [{ id: 'societe', label: 'Société & facturation', icon: Building2 }] },
];
const SECTION_INFO: Partial<Record<Section, string>> = {
  profil: 'Vos informations personnelles et votre fuseau horaire.',
  objectifs: 'Le nombre d\'appels et de messages que vous visez chaque jour. Ils alimentent les barres de progression du tableau de bord.',
  preferences: 'Réglages d\'affichage propres à cet appareil.',
  ia: 'L\'IA réécrit chaque email de séquence en variant le texte, ce qui évite que les messageries détectent des envois en série et les classent en spam.',
  espace: 'L\'identité d\'envoi de l\'espace de marque actif.',
  equipe: 'Créez des accès et choisissez le niveau de droits de chaque personne : administrateur, éditeur ou contributeur.',
  affectations: 'Répartissez les contacts entre les membres de l\'équipe pour que chacun sache qui il doit relancer.',
  doublons: 'Repérez les contacts en double (même email, téléphone ou entreprise) et fusionnez-les pour garder un historique unique.',
  pilotage: 'Activité de chaque membre : appels, messages, réponses et conversions sur la période choisie.',
  sequences: 'Suivez les emails de prospection automatique : envoyés, en attente ou en erreur, et reprenez la main si besoin.',
  integrations: 'Donnez à des agents ou outils externes un accès sécurisé au CRM via une clé dédiée, révocable à tout moment.',
  societe: 'Les informations de votre société reprises sur les devis et factures : raison sociale, SIRET, TVA, délais de paiement et numérotation.',
};
const ADMIN_TABS = ['equipe', 'affectations', 'doublons', 'pilotage', 'sequences', 'integrations'] as const;
type AdminTabId = typeof ADMIN_TABS[number];

const input = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm placeholder:text-slate-400 focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-200 disabled:bg-slate-50 disabled:text-slate-500';
const button = 'inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-50';

function Card({ title, hint, info, children }: { title: string; hint?: string; info?: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white">
      <div className="border-b border-slate-200 px-5 py-4"><h2 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">{title}{info && <InfoTip text={info} />}</h2>{hint && <p className="mt-0.5 text-sm text-slate-500">{hint}</p>}</div>
      <div className="space-y-4 p-5">{children}</div>
    </section>
  );
}
const Field = ({ label, hint, info, children }: { label: string; hint?: string; info?: string; children: ReactNode }) => (
  <label className="block"><span className="mb-1 flex items-center gap-1.5 text-[13px] font-medium text-slate-700">{label}{info && <InfoTip text={info} />}</span>{children}{hint && <span className="mt-1 block text-xs text-slate-400">{hint}</span>}</label>
);

function Profil({ profile }: { profile: Profile }) {
  const [name, setName] = useState(profile.full_name);
  const [tz, setTz] = useState(profile.timezone);
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const save = async () => {
    setState('saving');
    const { error } = await supabase.from('profiles').update({ full_name: name.trim(), timezone: tz }).eq('id', profile.id);
    setState(error ? 'error' : 'saved');
    if (!error) setTimeout(() => window.location.reload(), 700);
  };
  return (
    <div className="space-y-5">
      <Card title="Informations personnelles" hint="Votre nom apparaît dans les échanges, tâches et rapports.">
        <Field label="Nom complet" info="Affiché dans les échanges, tâches et rapports que vous créez, et visible par votre équipe."><input className={input} value={name} onChange={e => setName(e.target.value)} /></Field>
        <Field label="Adresse email" info="C'est votre identifiant de connexion. Un administrateur peut la modifier dans Équipe → Utilisateurs."><input className={input} value={profile.email} disabled /></Field>
        <Field label="Niveau d'accès" info="Définit ce que vous pouvez voir et modifier dans le CRM. Seul un administrateur peut le changer."><input className={input} value={roleLabel(profile.role)} disabled /></Field>
      </Card>
      <Card title="Fuseau horaire" hint="Utilisé pour les dates de relance, les tâches du jour et les rapports." info="Détermine ce que signifie « aujourd'hui » : tâches du jour, heures d'envoi des relances, statistiques quotidiennes. Choisissez le fuseau où vous travaillez.">
        <Field label="Fuseau"><select className={input} value={tz} onChange={e => setTz(e.target.value)}>{TIMEZONE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select></Field>
      </Card>
      <div className="flex items-center gap-3">
        <button className={button} onClick={() => void save()} disabled={state === 'saving' || !name.trim()}>{state === 'saved' ? <Check className="h-4 w-4" /> : null}{state === 'saving' ? 'Enregistrement…' : state === 'saved' ? 'Enregistré' : 'Enregistrer'}</button>
        {state === 'error' && <span className="text-sm text-red-600">Enregistrement impossible.</span>}
      </div>
    </div>
  );
}

const LANDING = navSections.flatMap(s => s.items).filter(i => !i.adminOnly && !i.id.startsWith('adm:') && !i.id.startsWith('growth')).map(i => ({ id: i.id, label: i.label }));

function Affichage() {
  const [landing, setLanding] = useState(() => localStorage.getItem('crm-landing-page') || 'dashboard');
  const [done, setDone] = useState(false);
  const reset = () => {
    Object.keys(localStorage).filter(k => k.startsWith('crm-contact-') || k.startsWith('crm-interaction-')).forEach(k => localStorage.removeItem(k));
    setDone(true); setTimeout(() => setDone(false), 2000);
  };
  return (
    <div className="space-y-5">
      <Card title="Page d'accueil" hint="La page affichée à l'ouverture du CRM." info="Choisissez l'écran que vous voulez retrouver à chaque ouverture. Ce choix est mémorisé sur cet appareil uniquement.">
        <Field label="Ouvrir sur"><select className={input} value={landing} onChange={e => { setLanding(e.target.value); localStorage.setItem('crm-landing-page', e.target.value); }}>{LANDING.map(l => <option key={l.id} value={l.id}>{l.label}</option>)}</select></Field>
      </Card>
      <Card title="Tableaux" hint="Colonnes affichées et ordre dans les listes de contacts et d'échanges." info="Si un tableau vous semble trop chargé ou qu'une colonne a disparu, cette action remet l'affichage par défaut. Vos données ne sont pas modifiées.">
        <button onClick={reset} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">{done ? <Check className="h-4 w-4 text-emerald-600" /> : <RotateCcw className="h-4 w-4" />}{done ? 'Colonnes réinitialisées' : 'Réinitialiser les colonnes'}</button>
      </Card>
    </div>
  );
}

function Expediteur() {
  const { brand } = useBrand();
  const rows: [string, string | null | undefined, string][] = [
    ['Espace', brand.name, 'La marque active. Changez d\'espace avec le sélecteur en haut de la barre latérale.'],
    ['Nom affiché', brand.from_name, 'Le nom de l\'expéditeur dans la boîte de réception du contact.'],
    ['Adresse d\'envoi', brand.from_email, 'L\'adresse depuis laquelle partent les emails.'],
    ['Réponses envoyées à', brand.reply_to, 'Adresse qui reçoit les réponses des contacts, si elle diffère de l\'adresse d\'envoi.'],
    ['Désinscription', brand.unsubscribe_email, 'Adresse proposée aux contacts qui ne veulent plus être sollicités. Obligatoire pour rester conforme au RGPD.'],
    ['Fournisseur', brand.email_provider === 'gmail' ? 'Gmail' : 'Resend', 'Service technique qui envoie les emails. Gmail permet aussi de lire et répondre dans la boîte mail du CRM.'],
  ];
  return (
    <Card title="Expéditeur des emails" hint="Identité utilisée pour la prospection automatique et la boîte mail de cet espace." info="C'est le nom et l'adresse que vos contacts voient quand ils reçoivent un email. Chaque espace de marque a sa propre identité.">
      <dl className="divide-y divide-slate-100 rounded-lg border border-slate-200">
        {rows.map(([k, v, tip]) => <div key={k} className="flex items-center justify-between gap-4 px-4 py-2.5 text-sm"><dt className="flex items-center gap-1.5 text-slate-500">{k}<InfoTip text={tip} /></dt><dd className="flex items-center gap-2 truncate font-medium text-slate-900">{v || '—'}{v && k.startsWith('Adresse') && <button onClick={() => void navigator.clipboard.writeText(v)} title="Copier" className="text-slate-400 hover:text-slate-900"><Copy className="h-3.5 w-3.5" /></button>}</dd></div>)}
      </dl>
      <p className="text-xs text-slate-400">Pour changer d'expéditeur ou connecter une boîte, configurez les secrets Gmail dans Supabase puis ouvrez Emailing → Boîte mail.</p>
    </Card>
  );
}

export default function Reglages({ profile, onOpenContact }: { profile: Profile; onOpenContact: (id: string) => void }) {
  const isAdmin = profile.role === 'admin';
  const groups = GROUPS.filter(g => !g.adminOnly || isAdmin);
  const [section, setSection] = useState<Section>(() => {
    const requested = sessionStorage.getItem('crm_admin_tab');
    return requested && ([...ADMIN_TABS, 'societe'] as readonly string[]).includes(requested) && isAdmin ? (requested as Section) : 'profil';
  });
  useEffect(() => { sessionStorage.removeItem('crm_admin_tab'); }, []);
  const current = groups.flatMap(g => g.items).find(i => i.id === section);

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Paramètres" subtitle="Votre compte, votre espace, votre équipe et vos automatisations." />
      <div className="grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
        <nav className="flex gap-1 overflow-x-auto lg:sticky lg:top-20 lg:block lg:space-y-5 lg:self-start lg:overflow-visible">
          {groups.map(g => (
            <div key={g.label} className="flex flex-shrink-0 gap-1 lg:block">
              <p className="hidden items-center gap-1.5 px-2.5 pb-1.5 text-[11px] font-medium text-slate-400 lg:flex">{g.label}{g.info && <InfoTip text={g.info} />}</p>
              <ul className="flex gap-1 lg:block lg:space-y-0.5">{g.items.map(i => (
                <li key={i.id}><button onClick={() => setSection(i.id)} className={`flex w-full items-center gap-2.5 whitespace-nowrap rounded-lg px-2.5 py-[7px] text-[13.5px] transition-colors ${section === i.id ? 'bg-slate-100 font-medium text-slate-900' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}`}><i.icon className="h-4 w-4 flex-shrink-0" />{i.label}</button></li>
              ))}</ul>
            </div>
          ))}
        </nav>
        <div className="min-w-0">
          {current && <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold tracking-tight text-slate-900">{current.label}{SECTION_INFO[section] && <InfoTip text={SECTION_INFO[section]!} />}</h2>}
          {section === 'profil' && <Profil profile={profile} />}
          {section === 'objectifs' && <Parametres section="objectifs" />}
          {section === 'ia' && <Parametres section="ia" />}
          {section === 'preferences' && <Affichage />}
          {section === 'espace' && <Expediteur />}
          {isAdmin && (ADMIN_TABS as readonly string[]).includes(section) && <Administration key={section} onOpenContact={onOpenContact} section={section as AdminTabId} />}
          {isAdmin && section === 'societe' && <AdminModule profile={profile} path="/settings" />}
        </div>
      </div>
    </div>
  );
}
