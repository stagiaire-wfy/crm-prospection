import { useEffect, useState } from 'react';
import { Bell, Calendar, Mail, MessageCircle, Phone, Plus, type LucideIcon } from 'lucide-react';
import { supabase } from '../lib/supabase';
import AdminOverview from '../components/AdminOverview';
import GrowthOverview from '../components/GrowthOverview';
import KpiCard from '../components/KpiCard';
import { KPIS, fetchKpiData, type Data } from '../lib/kpis';

type Task = { id: string; titre: string; date_echeance: string | null; contacts: { prenom: string; nom: string } | null };
type Activity = { id: string; type: string; resultat: string | null; date_heure: string; contacts: { prenom: string; nom: string } | null };
type Goals = { appels: number; messages: number; objAppels: number; objMessages: number; reponses: number; total: number };

const ICONS: Record<string, LucideIcon> = { Appel: Phone, Email: Mail, WhatsApp: MessageCircle, SMS: MessageCircle };
const MESSAGE_TYPES = ['Email', 'WhatsApp', 'SMS'];
const hello = () => { const h = new Date().getHours(); return h < 5 || h >= 18 ? 'Bonsoir' : 'Bonjour'; };

function Section({ title, action, children }: { title: string; action?: { label: string; onClick: () => void }; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white">
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
        <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
        {action && <button onClick={action.onClick} className="text-xs font-medium text-slate-500 hover:text-slate-900">{action.label}</button>}
      </div>
      {children}
    </section>
  );
}

function Progress({ label, value, goal }: { label: string; value: number; goal: number }) {
  const pct = Math.min(100, goal ? (value / goal) * 100 : 0);
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between text-sm"><span className="text-slate-600">{label}</span><span className="tabular-nums text-slate-900"><strong className="font-semibold">{value}</strong><span className="text-slate-400"> / {goal}</span></span></div>
      <div className="h-1.5 rounded-full bg-slate-100"><div className={`h-1.5 rounded-full transition-all duration-500 ${pct >= 100 ? 'bg-emerald-500' : 'bg-slate-900'}`} style={{ width: `${pct}%` }} /></div>
    </div>
  );
}

function MyKpis({ isAdmin, profileId, onNavigate }: { isAdmin: boolean; profileId?: string; onNavigate: (page: string) => void }) {
  const [data, setData] = useState<Data | null>(null);
  const ids = (() => { try { const s = JSON.parse(localStorage.getItem(`crm-kpis-v1:${profileId || 'default'}`) || 'null') as string[] | null; return s?.length ? s : null; } catch { return null; } })();
  const list = KPIS.filter(k => (isAdmin || !k.adminOnly) && (ids ? ids.includes(k.id) : ['p_echanges', 'p_taux_reponse', 'p_convertis', 'c_mrr'].includes(k.id))).slice(0, 8);
  useEffect(() => { void fetchKpiData(Date.now() - 60 * 864e5).then(setData); }, []);
  const now = Date.now(); const DAY = 864e5;
  const cur = { from: now - 30 * DAY, to: now + DAY }; const prev = { from: now - 60 * DAY, to: now - 30 * DAY };
  return (
    <section>
      <div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-semibold text-slate-900">Mes indicateurs · 30 jours</h2><button onClick={() => onNavigate('rapport')} className="text-xs font-medium text-slate-500 hover:text-slate-900">Choisir mes indicateurs</button></div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{list.map(k => <KpiCard key={k.id} k={k} data={data} cur={cur} prev={prev} />)}</div>
    </section>
  );
}

export default function Dashboard({ onNavigate, isAdmin, name, profileId }: { onNavigate: (page: string) => void; isAdmin: boolean; name?: string; profileId?: string }) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [overdue, setOverdue] = useState(0);
  const [activity, setActivity] = useState<Activity[]>([]);
  const [goals, setGoals] = useState<Goals>({ appels: 0, messages: 0, objAppels: 50, objMessages: 30, reponses: 0, total: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      const start = new Date(); start.setHours(0, 0, 0, 0);
      const end = new Date(start); end.setDate(end.getDate() + 1);
      const { data: { user } } = await supabase.auth.getUser();
      const [today, recent, pending, late, objectif] = await Promise.all([
        supabase.from('interactions').select('type, resultat').gte('date_heure', start.toISOString()).lt('date_heure', end.toISOString()),
        supabase.from('interactions').select('id, type, resultat, date_heure, contacts(prenom, nom)').order('date_heure', { ascending: false }).limit(6),
        supabase.from('taches').select('id, titre, date_echeance, contacts(prenom, nom)').eq('statut', 'En attente').order('date_echeance', { ascending: true, nullsFirst: false }).limit(6),
        supabase.from('taches').select('*', { count: 'exact', head: true }).eq('statut', 'En attente').lt('date_echeance', new Date().toISOString()),
        user ? supabase.from('objectifs').select('appels_objectif, messages_objectif').eq('date', start.toISOString().slice(0, 10)).eq('user_id', user.id).maybeSingle() : Promise.resolve({ data: null }),
      ]);
      if (!alive) return;
      const t = today.data ?? [];
      setGoals({
        appels: t.filter(i => i.type === 'Appel').length,
        messages: t.filter(i => MESSAGE_TYPES.includes(i.type)).length,
        reponses: t.filter(i => i.resultat === 'Répondu' || i.resultat === 'Intéressé').length,
        total: t.length,
        objAppels: objectif.data?.appels_objectif || 50,
        objMessages: objectif.data?.messages_objectif || 30,
      });
      setActivity((recent.data ?? []) as unknown as Activity[]);
      setTasks((pending.data ?? []) as unknown as Task[]);
      setOverdue(late.count ?? 0);
      setLoading(false);
    })();
    return () => { alive = false; };
  }, []);

  const first = name?.split(' ')[0];
  const date = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  const rate = goals.total ? Math.round((goals.reponses / goals.total) * 100) : 0;

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{hello()}{first ? `, ${first}` : ''}</h1>
          <p className="mt-1 text-sm capitalize text-slate-500">{date}</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => onNavigate('taches')} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"><Calendar className="h-4 w-4" />Tâches</button>
          <button onClick={() => onNavigate('relances')} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"><Bell className="h-4 w-4" />Relances</button>
          <button onClick={() => onNavigate('contacts')} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800"><Plus className="h-4 w-4" />Contact</button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Section title={overdue ? `À traiter · ${overdue} en retard` : 'À traiter'} action={{ label: 'Tout voir', onClick: () => onNavigate('taches') }}>
          {loading ? <div className="h-48 animate-pulse bg-slate-50" /> : tasks.length === 0 ? (
            <p className="px-5 py-12 text-center text-sm text-slate-400">Rien d'urgent. Vous êtes à jour.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {tasks.map(t => {
                const late = t.date_echeance && new Date(t.date_echeance) < new Date();
                return (
                  <li key={t.id}>
                    <button onClick={() => onNavigate('taches')} className="flex w-full items-center justify-between gap-4 px-5 py-3 text-left hover:bg-slate-50">
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-slate-900">{t.titre}</span>
                        {t.contacts && <span className="block truncate text-xs text-slate-400">{t.contacts.prenom} {t.contacts.nom}</span>}
                      </span>
                      {t.date_echeance && <span className={`flex-shrink-0 rounded-md px-2 py-0.5 text-xs font-medium ${late ? 'bg-red-50 text-red-700' : 'bg-slate-100 text-slate-600'}`}>{new Date(t.date_echeance).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Section>

        <Section title="Objectifs du jour">
          <div className="space-y-5 p-5">
            <Progress label="Appels" value={goals.appels} goal={goals.objAppels} />
            <Progress label="Messages" value={goals.messages} goal={goals.objMessages} />
            <div className="flex items-center justify-between border-t border-slate-100 pt-4 text-sm">
              <span className="text-slate-600">Taux de réponse</span>
              <span className="tabular-nums text-slate-900"><strong className="font-semibold">{rate} %</strong><span className="text-slate-400"> · {goals.reponses} sur {goals.total}</span></span>
            </div>
          </div>
        </Section>
      </div>

      <MyKpis isAdmin={isAdmin} profileId={profileId} onNavigate={onNavigate} />
      {isAdmin && <AdminOverview onNavigate={onNavigate} />}
      {isAdmin && <GrowthOverview onNavigate={onNavigate} />}

      <Section title="Activité récente" action={{ label: 'Tous les échanges', onClick: () => onNavigate('interactions') }}>
        {loading ? <div className="h-32 animate-pulse bg-slate-50" /> : activity.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-slate-400">Aucun échange enregistré pour l'instant.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {activity.map(a => {
              const Icon = ICONS[a.type] ?? MessageCircle;
              return (
                <li key={a.id} className="flex items-center gap-3 px-5 py-3">
                  <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600"><Icon className="h-4 w-4" /></span>
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-slate-900">{a.contacts ? `${a.contacts.prenom} ${a.contacts.nom}` : 'Contact supprimé'}</span><span className="block text-xs text-slate-400">{a.type}{a.resultat ? ` · ${a.resultat}` : ''}</span></span>
                  <span className="flex-shrink-0 text-xs text-slate-400">{new Date(a.date_heure).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                </li>
              );
            })}
          </ul>
        )}
      </Section>
    </div>
  );
}
