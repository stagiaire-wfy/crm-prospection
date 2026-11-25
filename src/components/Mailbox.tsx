import { useCallback, useEffect, useState } from 'react';
import { Inbox, Loader2, PenSquare, RefreshCw, Search, Send, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import type { Template } from '../types/database';

type Thread = { id: string; count: number; subject: string; from: string; to: string; snippet: string; date: string | null; unread: boolean };
type Message = { id: string; from: string; to: string; date: string | null; subject: string; messageId: string; references: string; html: string; text: string };
type Status = { connected: boolean; email?: string; code?: string; error?: string };

const call = async <T,>(body: Record<string, unknown>): Promise<T & { error?: string; code?: string }> => {
  const { data, error } = await supabase.functions.invoke('mailbox', { body });
  if (error) {
    let detail: { error?: string; code?: string } = {};
    try { detail = await (error as unknown as { context: Response }).context.json(); } catch { /* corps vide */ }
    return { error: detail.error || error.message, code: detail.code || 'error' } as T & { error?: string; code?: string };
  }
  return data as T & { error?: string; code?: string };
};

const nameOf = (value: string) => value.replace(/<.*>/, '').replace(/"/g, '').trim() || value;
const addressOf = (value: string) => value.match(/<([^>]+)>/)?.[1] ?? value.trim();
const when = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso); const same = d.toDateString() === new Date().toDateString();
  return same ? d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
};

export default function Mailbox({ templates }: { templates: Template[] }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [folder, setFolder] = useState<'inbox' | 'sent'>('inbox');
  const [query, setQuery] = useState('');
  const [threads, setThreads] = useState<Thread[]>([]);
  const [loading, setLoading] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [compose, setCompose] = useState<{ to: string; subject: string; text: string } | null>(null);

  const load = useCallback(async (f = folder, q = query) => {
    setLoading(true);
    const r = await call<{ threads: Thread[] }>({ action: 'list', folder: f, q });
    setLoading(false);
    if (r.error) { setStatus({ connected: false, code: r.code, error: r.error }); return; }
    setStatus(s => ({ connected: true, email: s?.email }));
    setThreads(r.threads ?? []);
  }, [folder, query]);

  useEffect(() => {
    (async () => {
      const r = await call<{ connected: boolean; email: string }>({ action: 'status' });
      if (r.error || !r.connected) { setStatus({ connected: false, code: r.code, error: r.error }); return; }
      setStatus({ connected: true, email: r.email });
      void load('inbox', '');
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const openThread = async (id: string) => {
    setOpenId(id); setMessages([]); setReply(''); setNotice(null);
    const r = await call<{ messages: Message[] }>({ action: 'thread', id });
    if (r.error) setNotice({ ok: false, text: r.error }); else setMessages(r.messages ?? []);
  };

  const send = async (payload: Record<string, unknown>, done: () => void) => {
    setSending(true); setNotice(null);
    const r = await call<{ success: boolean }>({ action: 'send', ...payload });
    setSending(false);
    if (r.error) { setNotice({ ok: false, text: r.error }); return; }
    setNotice({ ok: true, text: 'Message envoyé.' }); done();
    if (openId) void openThread(openId);
    void load();
  };

  const sendReply = () => {
    const last = messages[messages.length - 1]; if (!last || !reply.trim() || !status?.email) return;
    const mine = last.from.toLowerCase().includes(status.email.toLowerCase());
    const to = addressOf(mine ? last.to : last.from);
    const subject = /^re:/i.test(last.subject) ? last.subject : `Re: ${last.subject}`;
    void send({ to, subject, text: reply.trim(), threadId: openId, inReplyTo: last.messageId, references: [last.references, last.messageId].filter(Boolean).join(' ') }, () => setReply(''));
  };

  // État non connecté : guide de connexion
  if (status && !status.connected) {
    const scope = status.code === 'missing_scope';
    return (
      <div className="mx-auto max-w-xl rounded-xl border border-slate-200 bg-white p-8 text-center">
        <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-slate-100"><Inbox className="h-5 w-5 text-slate-500" /></div>
        <h2 className="text-lg font-semibold text-slate-900">Connectez votre boîte mail</h2>
        <p className="mt-2 text-sm text-slate-500">{scope
          ? "Votre connexion Gmail permet d'envoyer mais pas de lire les messages. Autorisez à nouveau le compte avec les droits « gmail.modify » pour afficher et traiter vos conversations."
          : "Lisez vos conversations Gmail, répondez et écrivez directement depuis le CRM. Chaque message envoyé à un contact est ajouté à son historique."}</p>
        <ol className="mx-auto mt-5 max-w-sm space-y-2 text-left text-sm text-slate-600">
          <li><span className="mr-2 font-semibold text-slate-900">1.</span>Déployez la fonction <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">mailbox</code> sur Supabase.</li>
          <li><span className="mr-2 font-semibold text-slate-900">2.</span>Renseignez les secrets <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">GMAIL_CLIENT_ID</code>, <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">GMAIL_CLIENT_SECRET</code> et <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">GMAIL_REFRESH_TOKEN</code>.</li>
          <li><span className="mr-2 font-semibold text-slate-900">3.</span>Autorisez le compte avec la portée <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">gmail.modify</code>.</li>
        </ol>
        {status.error && <p className="mt-5 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">{status.error}</p>}
        <button onClick={() => { setStatus(null); void (async () => { const r = await call<{ connected: boolean; email: string }>({ action: 'status' }); if (r.error || !r.connected) setStatus({ connected: false, code: r.code, error: r.error }); else { setStatus({ connected: true, email: r.email }); void load('inbox', ''); } })(); }}
          className="mt-6 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"><RefreshCw className="h-4 w-4" />Vérifier la connexion</button>
      </div>
    );
  }
  if (!status) return <div className="flex h-64 items-center justify-center"><Loader2 className="h-5 w-5 animate-spin text-slate-400" /></div>;

  return (
    <div className="grid h-[calc(100vh-15rem)] min-h-[480px] overflow-hidden rounded-xl border border-slate-200 bg-white lg:grid-cols-[340px_minmax(0,1fr)]">
      {/* Liste des conversations */}
      <div className={`flex min-h-0 flex-col border-slate-200 lg:border-r ${openId ? 'hidden lg:flex' : 'flex'}`}>
        <div className="space-y-3 border-b border-slate-200 p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-sm">
              {(['inbox', 'sent'] as const).map(f => <button key={f} onClick={() => { setFolder(f); void load(f, query); }} className={`rounded-md px-3 py-1 font-medium ${folder === f ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900'}`}>{f === 'inbox' ? 'Réception' : 'Envoyés'}</button>)}
            </div>
            <div className="flex gap-1">
              <button onClick={() => void load()} title="Actualiser" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /></button>
              <button onClick={() => setCompose({ to: '', subject: '', text: '' })} title="Nouveau message" className="rounded-lg bg-slate-900 p-2 text-white hover:bg-slate-800"><PenSquare className="h-4 w-4" /></button>
            </div>
          </div>
          <form onSubmit={e => { e.preventDefault(); void load(folder, query); }} className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Rechercher dans la boîte…" className="w-full rounded-lg border border-slate-300 py-1.5 pl-9 pr-3 text-sm focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-200" />
          </form>
          {status.email && <p className="truncate text-xs text-slate-400">Connecté : {status.email}</p>}
        </div>
        <ul className="min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto">
          {threads.map(t => (
            <li key={t.id}><button onClick={() => void openThread(t.id)} className={`block w-full px-4 py-3 text-left hover:bg-slate-50 ${openId === t.id ? 'bg-slate-50' : ''}`}>
              <span className="flex items-baseline justify-between gap-2"><span className={`truncate text-sm ${t.unread ? 'font-semibold text-slate-900' : 'text-slate-700'}`}>{nameOf(folder === 'sent' ? t.to : t.from)}</span><span className="flex-shrink-0 text-xs text-slate-400">{when(t.date)}</span></span>
              <span className={`mt-0.5 block truncate text-sm ${t.unread ? 'font-medium text-slate-900' : 'text-slate-600'}`}>{t.subject}{t.count > 1 && <span className="ml-1.5 text-xs text-slate-400">{t.count}</span>}</span>
              <span className="mt-0.5 block truncate text-xs text-slate-400">{t.snippet}</span>
            </button></li>
          ))}
          {!loading && threads.length === 0 && <li className="px-4 py-12 text-center text-sm text-slate-400">Aucune conversation.</li>}
        </ul>
      </div>

      {/* Conversation */}
      <div className={`min-h-0 flex-col ${openId ? 'flex' : 'hidden lg:flex'}`}>
        {!openId ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 text-sm text-slate-400"><Inbox className="h-6 w-6" />Sélectionnez une conversation</div>
        ) : (
          <>
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
              <h2 className="truncate text-sm font-semibold text-slate-900">{messages[0]?.subject || '…'}</h2>
              <button onClick={() => setOpenId(null)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 lg:hidden"><X className="h-4 w-4" /></button>
            </div>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
              {messages.length === 0 && <Loader2 className="mx-auto h-5 w-5 animate-spin text-slate-400" />}
              {messages.map(m => (
                <article key={m.id} className="rounded-xl border border-slate-200">
                  <header className="flex items-baseline justify-between gap-3 border-b border-slate-100 px-4 py-2.5"><span className="truncate text-sm font-medium text-slate-900">{nameOf(m.from)}</span><span className="flex-shrink-0 text-xs text-slate-400">{m.date ? new Date(m.date).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''}</span></header>
                  {m.html
                    ? <iframe title={m.id} sandbox="" srcDoc={`<base target="_blank"><style>body{font:14px/1.5 Arial,sans-serif;color:#171717;margin:12px}img{max-width:100%}</style>${m.html}`} className="h-72 w-full rounded-b-xl" />
                    : <pre className="whitespace-pre-wrap px-4 py-3 font-sans text-sm text-slate-700">{m.text}</pre>}
                </article>
              ))}
            </div>
            <div className="border-t border-slate-200 p-4">
              {notice && <p className={`mb-2 text-sm ${notice.ok ? 'text-emerald-600' : 'text-red-600'}`}>{notice.text}</p>}
              <textarea value={reply} onChange={e => setReply(e.target.value)} rows={3} placeholder="Écrire une réponse…" className="w-full resize-none rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-200" />
              <div className="mt-2 flex justify-end"><button onClick={sendReply} disabled={sending || !reply.trim() || messages.length === 0} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50">{sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}Répondre</button></div>
            </div>
          </>
        )}
      </div>

      {/* Nouveau message */}
      {compose && (
        <div className="fixed inset-0 z-[1200] flex items-end justify-center bg-black/30 p-0 sm:items-center sm:p-4">
          <div className="w-full max-w-xl rounded-t-2xl bg-white shadow-xl sm:rounded-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3"><h3 className="text-sm font-semibold text-slate-900">Nouveau message</h3><button onClick={() => setCompose(null)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button></div>
            <div className="space-y-3 p-5">
              <input value={compose.to} onChange={e => setCompose({ ...compose, to: e.target.value })} placeholder="Destinataire (email)" type="email" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-200" />
              <input value={compose.subject} onChange={e => setCompose({ ...compose, subject: e.target.value })} placeholder="Objet" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-200" />
              {templates.length > 0 && (
                <select defaultValue="" onChange={e => { const t = templates.find(x => x.id === e.target.value); if (t) setCompose(c => c && ({ ...c, subject: c.subject || t.objet || t.titre, text: t.contenu.replace(/<[^>]+>/g, '') })); }} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-600">
                  <option value="">Utiliser un modèle…</option>{templates.filter(t => t.type === 'Email').map(t => <option key={t.id} value={t.id}>{t.titre}</option>)}
                </select>
              )}
              <textarea value={compose.text} onChange={e => setCompose({ ...compose, text: e.target.value })} rows={8} placeholder="Votre message…" className="w-full resize-none rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-200" />
              {notice && !notice.ok && <p className="text-sm text-red-600">{notice.text}</p>}
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3">
              <button onClick={() => setCompose(null)} className="rounded-lg px-3.5 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100">Annuler</button>
              <button disabled={sending || !compose.to || !compose.subject || !compose.text} onClick={() => void send({ to: compose.to, subject: compose.subject, text: compose.text }, () => setCompose(null))} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50">{sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}Envoyer</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
