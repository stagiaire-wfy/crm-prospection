import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Download, Forward, Loader2, Paperclip, Reply, ReplyAll } from 'lucide-react';
import type { Template } from '../../types/database';
import { Message, addressOf, downloadAttachment, fileSize, longDate, nameOf, plainText, shortDate, splitAddresses } from './api';
import Assistant, { ReadAloud } from './Assistant';
import Composer, { Draft } from './Composer';

const esc = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const textHtml = (text: string) => esc(text).replace(/\n/g, '<br>');
const quoted = (m: Message) => `<p>Le ${esc(longDate(m.date))}, ${esc(m.from)} a écrit :</p>${m.html || textHtml(m.text)}`;
const prefixed = (prefix: string, subject: string) => new RegExp(`^${prefix}\\s*:`, 'i').test(subject) ? subject : `${prefix}: ${subject}`;

export function draftFor(mode: 'reply' | 'replyAll' | 'forward', message: Message, threadId: string, me: string, text = ''): Draft {
  const mine = addressOf(message.from).toLowerCase() === me.toLowerCase();
  const others = (list: string[], exclude: string[]) => list.filter(v => ![me.toLowerCase(), ...exclude].includes(addressOf(v).toLowerCase()));
  if (mode === 'forward') {
    return {
      mode, to: '', cc: '', bcc: '', subject: prefixed('Tr', message.subject), text,
      quotedHtml: `<p>---------- Message transféré ----------<br>De : ${esc(message.from)}<br>Date : ${esc(longDate(message.date))}<br>Objet : ${esc(message.subject)}<br>À : ${esc(message.to)}</p>${message.html || textHtml(message.text)}`,
      forward: message.attachments.map(a => ({ messageId: message.id, attachmentId: a.id, filename: a.filename, contentType: a.mimeType })),
    };
  }
  const to = mine ? splitAddresses(message.to) : [message.replyTo || message.from];
  const direct = to.map(v => addressOf(v).toLowerCase());
  const cc = mode === 'replyAll' ? others([...(mine ? [] : splitAddresses(message.to)), ...splitAddresses(message.cc)], direct) : [];
  return {
    mode, to: to.join(', '), cc: cc.join(', '), bcc: '', subject: prefixed('Re', message.subject), text, threadId,
    inReplyTo: message.messageId, references: [message.references, message.messageId].filter(Boolean).join(' '), quotedHtml: quoted(message),
  };
}

// Corps HTML isolé : aucun script ne s'exécute ; la hauteur suit le contenu.
function HtmlBody({ html, title }: { html: string; title: string }) {
  const [height, setHeight] = useState(120);
  const measure = (frame: HTMLIFrameElement) => {
    const body = frame.contentDocument?.body;
    if (!body) return;
    const update = () => setHeight(Math.ceil(body.getBoundingClientRect().height) + 24);
    update();
    new ResizeObserver(update).observe(body);
  };
  const doc = `<!doctype html><meta charset="utf-8"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="script-src 'none'; form-action 'none'; frame-src 'none'"><base target="_blank"><style>html{overflow-y:hidden}body{margin:0;padding:4px 0;font:14px/1.55 Arial,sans-serif;color:#171717;overflow-wrap:break-word}img{max-width:100%;height:auto}</style><body dir="auto">${html}</body>`;
  return <iframe title={title} sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox" srcDoc={doc} onLoad={e => measure(e.currentTarget)} style={{ height }} className="w-full border-0" />;
}

function MessageCard({ message, open, onToggle, onReply, onError }: { message: Message; open: boolean; onToggle: () => void; onReply: (mode: 'reply' | 'replyAll' | 'forward') => void; onError: (message: string) => void }) {
  const [busy, setBusy] = useState('');
  const name = nameOf(message.from);
  const download = async (index: number) => {
    const attachment = message.attachments[index];
    setBusy(attachment.id);
    const error = await downloadAttachment(message.id, attachment);
    setBusy('');
    if (error) onError(error);
  };
  const action = (mode: 'reply' | 'replyAll' | 'forward', label: string, icon: React.ReactNode) => (
    <button type="button" title={label} aria-label={label} onClick={() => onReply(mode)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-900">{icon}</button>
  );

  return (
    <article className="border-b border-slate-100 py-3">
      <header className="flex items-start gap-3">
        <button type="button" onClick={onToggle} aria-expanded={open} className="flex min-w-0 flex-1 items-start gap-3 text-left">
          <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-slate-900 text-sm font-semibold text-white">{name.charAt(0).toUpperCase()}</span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm"><span className="font-semibold text-slate-900">{name}</span>{open && <span className="ml-1.5 text-slate-400">&lt;{addressOf(message.from)}&gt;</span>}</span>
            <span className="block truncate text-xs text-slate-500">{open ? <>à {splitAddresses(message.to).map(nameOf).join(', ')}{message.cc && ` · cc ${splitAddresses(message.cc).map(nameOf).join(', ')}`}</> : message.snippet}</span>
          </span>
        </button>
        <span className="flex-shrink-0 pt-1 text-xs text-slate-400" title={longDate(message.date)}>{open ? longDate(message.date) : shortDate(message.date)}</span>
        {open && <span className="flex flex-shrink-0">{action('reply', 'Répondre', <Reply className="h-4 w-4" />)}{action('forward', 'Transférer', <Forward className="h-4 w-4" />)}</span>}
      </header>
      {open && (
        <div className="mt-3 sm:pl-12">
          {message.html ? <HtmlBody html={message.html} title={`Message de ${name}`} /> : <pre dir="auto" className="whitespace-pre-wrap break-words font-sans text-sm leading-relaxed text-slate-800">{message.text}</pre>}
          {message.attachments.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-2">
              {message.attachments.map((a, i) => (
                <li key={a.id}><button type="button" onClick={() => void download(i)} title={`Télécharger ${a.filename}`} className="flex max-w-[260px] items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-left text-xs hover:bg-slate-50">
                  <Paperclip className="h-4 w-4 flex-shrink-0 text-slate-400" />
                  <span className="min-w-0"><span className="block truncate font-medium text-slate-800">{a.filename}</span><span className="text-slate-400">{fileSize(a.size)}</span></span>
                  {busy === a.id ? <Loader2 className="h-4 w-4 animate-spin text-slate-400" /> : <Download className="h-4 w-4 text-slate-400" />}
                </button></li>
              ))}
            </ul>
          )}
        </div>
      )}
    </article>
  );
}

type Props = {
  threadId: string; messages: Message[]; me: string; templates: Template[]; signature: string; labelChips: React.ReactNode;
  onSent: () => void; onError: (message: string) => void;
};

export default function Reader({ threadId, messages, me, templates, signature, labelChips, onSent, onError }: Props) {
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [draft, setDraft] = useState<Draft | null>(null);
  const [draftKey, setDraftKey] = useState(0);
  const last = messages[messages.length - 1];
  const replyBox = useRef<HTMLDivElement>(null);

  // Défile vers la réponse à son ouverture seulement, pas à chaque frappe.
  useEffect(() => { replyBox.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [draftKey]);

  // Comme Gmail : le dernier message et les non lus sont dépliés.
  useEffect(() => { setExpanded(new Set(messages.filter((m, i) => m.unread || i === messages.length - 1).map(m => m.id))); }, [messages]);

  if (!last) return null;
  const start = (mode: 'reply' | 'replyAll' | 'forward', message: Message, text = '') => { setDraft(draftFor(mode, message, threadId, me, text)); setDraftKey(k => k + 1); };
  const lastReceived = [...messages].reverse().find(m => addressOf(m.from).toLowerCase() !== me.toLowerCase()) ?? last;
  const pill = (mode: 'reply' | 'replyAll' | 'forward', label: string, icon: React.ReactNode) => (
    <button type="button" onClick={() => start(mode, last)} className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">{icon}{label}</button>
  );

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-4 sm:px-8">
      <div className="flex flex-wrap items-center gap-2">
        <h2 dir="auto" className="text-xl font-semibold tracking-tight text-slate-900">{messages[0].subject || '(sans objet)'}</h2>
        {labelChips}
        <span className="ml-auto"><ReadAloud key={lastReceived.id} text={`Message de ${nameOf(lastReceived.from)}. ${lastReceived.subject}. ${(lastReceived.text || plainText(lastReceived.html)).split('\n').filter(l => !l.startsWith('>')).join('\n')}`} /></span>
      </div>
      <div className="mt-2">
        {messages.map(m => (
          <MessageCard key={m.id} message={m} open={expanded.has(m.id)} onError={onError} onReply={mode => start(mode, m)}
            onToggle={() => setExpanded(previous => { const next = new Set(previous); if (next.has(m.id)) next.delete(m.id); else next.add(m.id); return next; })} />
        ))}
      </div>
      {messages.length > 2 && expanded.size < messages.length && (
        <button type="button" onClick={() => setExpanded(new Set(messages.map(m => m.id)))} className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900"><ChevronDown className="h-3.5 w-3.5" />Tout déplier</button>
      )}
      <div className="mt-5 space-y-4">
        <Assistant threadId={threadId} onUse={text => start('reply', lastReceived, text)} />
        {draft ? (
          <div ref={replyBox}>
            <Composer key={draftKey} inline draft={draft} onChange={setDraft} onClose={() => setDraft(null)} onSent={() => { setDraft(null); onSent(); }} templates={templates} signature={signature} />
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {pill('reply', 'Répondre', <Reply className="h-4 w-4" />)}
            {(splitAddresses(last.to).length + splitAddresses(last.cc).length > 1) && pill('replyAll', 'Répondre à tous', <ReplyAll className="h-4 w-4" />)}
            {pill('forward', 'Transférer', <Forward className="h-4 w-4" />)}
          </div>
        )}
      </div>
    </div>
  );
}
