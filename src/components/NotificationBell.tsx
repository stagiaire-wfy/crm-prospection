import { useState, useRef, useEffect, useCallback } from 'react';
import { Bell, X, ChevronRight, Clock, AlertCircle, Bot, Check } from 'lucide-react';
import { useRelanceNotifications } from '../hooks/useRelanceNotifications';
import { supabase } from '../lib/supabase';
import { isActionable, loadSuivi, type Todo } from '../admin/lib/suivi';

type Props = {
  onNavigate: (page: string) => void;
};

type AiWarningAlert = {
  id: string;
  ai_warning: string;
  ai_model: string | null;
  recipient_email: string | null;
  subject: string | null;
  started_at: string;
  contacts?: { entreprise: string; prenom: string; nom: string } | null;
  email_sequences?: { titre: string } | null;
};

export default function NotificationBell({ onNavigate }: Props) {
  const { alerts, count: relanceCount, reload } = useRelanceNotifications();
  const [aiWarnings, setAiWarnings] = useState<AiWarningAlert[]>([]);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const [clientTodos, setClientTodos] = useState<Todo[]>([]);
  // Rapports mensuels à faire (créés le 15 pour chaque client actif).
  const [reportTasks, setReportTasks] = useState<{ id: string; titre: string }[]>([]);
  const count = relanceCount + aiWarnings.length + clientTodos.length + reportTasks.length;

  const loadReportTasks = useCallback(async () => {
    const { data } = await supabase.from('taches').select('id, titre').like('source_key', 'rapport:%').eq('statut', 'En attente').order('titre');
    setReportTasks(data ?? []);
  }, []);
  useEffect(() => {
    void loadReportTasks();
    const interval = window.setInterval(() => void loadReportTasks(), 300000);
    return () => window.clearInterval(interval);
  }, [loadReportTasks]);

  // Suivi clients : réservé aux administrateurs (la RLS ne renvoie rien aux autres comptes).
  const loadClientTodos = useCallback(async () => {
    try { setClientTodos((await loadSuivi()).todos.filter(t => isActionable(t))); }
    catch (error) { console.error('Suivi clients :', error); }
  }, []);

  useEffect(() => {
    void loadClientTodos();
    const interval = window.setInterval(() => void loadClientTodos(), 300000);
    return () => window.clearInterval(interval);
  }, [loadClientTodos]);

  const loadAiWarnings = useCallback(async () => {
    const { data } = await supabase.from('email_sequence_attempts')
      .select('id, ai_warning, ai_model, recipient_email, subject, started_at, contacts(entreprise, prenom, nom), email_sequences(titre)')
      .not('ai_warning', 'is', null)
      .is('ai_warning_acknowledged_at', null)
      .order('started_at', { ascending: false })
      .limit(20);
    setAiWarnings((data || []) as unknown as AiWarningAlert[]);
  }, []);

  useEffect(() => {
    void loadAiWarnings();
    const interval = window.setInterval(() => void loadAiWarnings(), 30000);
    return () => window.clearInterval(interval);
  }, [loadAiWarnings]);

  useEffect(() => {
    if (open) { void loadAiWarnings(); void loadClientTodos(); void loadReportTasks(); reload(); }
  }, [open, loadAiWarnings, loadClientTodos, loadReportTasks, reload]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const markDone = async (id: string) => {
    await supabase.from('relances').update({ statut: 'fait' }).eq('id', id);
    reload();
  };

  const acknowledgeAiWarning = async (id: string) => {
    const { error } = await supabase.from('email_sequence_attempts')
      .update({ ai_warning_acknowledged_at: new Date().toISOString() })
      .eq('id', id);
    if (!error) setAiWarnings(current => current.filter(warning => warning.id !== id));
  };

  const fmtDate = (d: string) =>
    new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen(o => !o)}
        className={`relative p-2.5 rounded-xl transition-colors ${count > 0 ? 'bg-amber-50 hover:bg-amber-100' : 'hover:bg-slate-100'}`}
      >
        <Bell className={`w-5 h-5 ${count > 0 ? 'text-amber-500' : 'text-slate-500'}`} />
        {count > 0 && (
          <span className="absolute -top-1 -right-1 w-5 h-5 bg-red-500 text-white text-xs font-semibold rounded-full flex items-center justify-center leading-none">
            {count > 9 ? '9+' : count}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed left-3 right-3 top-16 z-50 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-slate-600" />
              <p className="font-semibold text-slate-900 text-sm">Notifications</p>
            </div>
            <button onClick={() => setOpen(false)} className="p-1 hover:bg-slate-100 rounded-lg">
              <X className="w-3.5 h-3.5 text-slate-400" />
            </button>
          </div>

          {count === 0 ? (
            <div className="px-4 py-8 text-center">
              <Bell className="w-8 h-8 text-slate-200 mx-auto mb-2" />
              <p className="text-sm text-slate-400 font-medium">Aucune notification</p>
              <p className="text-xs text-slate-300 mt-1">Vous êtes à jour !</p>
            </div>
          ) : (
            <div className="max-h-96 overflow-y-auto divide-y divide-slate-100">
              {reportTasks.length > 0 && (
                <div className="bg-blue-50/60 px-4 py-3">
                  <button type="button" onClick={() => { onNavigate('taches'); setOpen(false); }} className="block w-full text-left">
                    <span className="block text-sm font-semibold text-slate-900">Rapports clients à faire ({reportTasks.length})</span>
                    <span className="block text-xs text-blue-700">Voir dans les tâches</span>
                  </button>
                  <ul className="mt-1.5 space-y-0.5">{reportTasks.map(task => <li key={task.id} className="truncate text-xs text-slate-600">• {task.titre.replace('Rapport mensuel à faire : ', '')}</li>)}</ul>
                </div>
              )}
              {clientTodos.map(todo => (
                <button key={todo.key} type="button" onClick={() => { onNavigate('adm:/suivi'); setOpen(false); }} className="block w-full px-4 py-3 text-left hover:bg-slate-50">
                  <span className="block truncate text-sm font-semibold text-slate-900">{todo.title}</span>
                  <span className="block truncate text-xs text-slate-500">{todo.detail}</span>
                </button>
              ))}
              {aiWarnings.map(warning => {
                const contactName = warning.contacts?.entreprise || [warning.contacts?.prenom, warning.contacts?.nom].filter(Boolean).join(' ') || warning.recipient_email || 'Prospect';
                return <div key={warning.id} className="bg-amber-50/60 px-4 py-3">
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-amber-500 text-white"><Bot className="h-4 w-4" /></div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5"><p className="truncate text-sm font-semibold text-slate-900">Reformulation IA impossible</p><span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-700">MAIL ENVOYÉ</span></div>
                      <p className="mt-0.5 truncate text-xs font-medium text-slate-700">{contactName} · {warning.email_sequences?.titre || warning.subject || 'Séquence'}</p>
                      <p className="mt-1 line-clamp-3 text-[10px] leading-relaxed text-amber-800">{warning.ai_warning}</p>
                      {warning.ai_model && <p className="mt-1 text-[9px] font-semibold text-amber-600">Modèle : {warning.ai_model}</p>}
                    </div>
                    <button onClick={() => void acknowledgeAiWarning(warning.id)} className="flex-shrink-0 rounded-lg bg-white p-1.5 text-emerald-600 shadow-sm hover:bg-emerald-50" title="Marquer comme lu"><Check className="h-3.5 w-3.5" /></button>
                  </div>
                </div>;
              })}
              {alerts.map(alert => (
                <div key={alert.id} className={`px-4 py-3 flex items-start gap-3 hover:bg-slate-50 transition-colors ${alert.isToday ? 'bg-amber-50/50' : alert.isPast ? 'bg-red-50/30' : ''}`}>
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-semibold flex-shrink-0 mt-0.5 ${alert.isPast && !alert.isToday ? 'bg-red-400' : 'bg-amber-400'}`}>
                    {alert.contact.prenom?.[0]?.toUpperCase()}{alert.contact.nom?.[0]?.toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="text-sm font-semibold text-slate-900 truncate">{alert.contact.prenom} {alert.contact.nom}</p>
                      <span className={`text-xs px-1.5 py-0.5 rounded-full font-semibold flex-shrink-0 ${alert.isToday ? 'bg-amber-100 text-amber-700' : 'bg-red-100 text-red-700'}`}>
                        {alert.label}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 mt-0.5">
                      {alert.isToday
                        ? <><Clock className="w-3 h-3 text-amber-500" /><span className="text-xs text-amber-600 font-medium">Aujourd'hui</span></>
                        : <><AlertCircle className="w-3 h-3 text-red-500" /><span className="text-xs text-red-600 font-medium">En retard — {fmtDate(alert.date_relance)}</span></>
                      }
                    </div>
                  </div>
                  <button
                    onClick={() => markDone(alert.id)}
                    className="flex-shrink-0 px-2 py-1 bg-emerald-100 text-emerald-700 rounded-lg text-xs font-semibold hover:bg-emerald-200 transition-colors"
                  >
                    Fait
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="grid gap-2 border-t border-slate-100 px-4 py-3">
            {aiWarnings.length > 0 && <button onClick={() => { sessionStorage.setItem('crm_admin_tab', 'sequences'); onNavigate('administration'); setOpen(false); }} className="flex w-full items-center justify-center gap-2 text-sm font-semibold text-violet-600 hover:text-violet-700">Voir le journal des emails<ChevronRight className="h-4 w-4" /></button>}
            {alerts.length > 0 && <button onClick={() => { onNavigate('relances'); setOpen(false); }} className="flex w-full items-center justify-center gap-2 text-sm font-semibold text-blue-600 hover:text-blue-700">Voir toutes les relances<ChevronRight className="h-4 w-4" /></button>}
          </div>
        </div>
      )}
    </div>
  );
}
