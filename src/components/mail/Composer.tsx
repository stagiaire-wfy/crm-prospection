import { useState } from 'react';
import { Loader2, Maximize2, Minimize2, Paperclip, Send, X } from 'lucide-react';
import type { Template } from '../../types/database';
import { call, fileSize, plainText, toBase64 } from './api';
import { RewriteButton } from './Assistant';

export type Draft = {
  mode: 'new' | 'reply' | 'replyAll' | 'forward';
  to: string; cc: string; bcc: string; subject: string; text: string;
  threadId?: string; inReplyTo?: string; references?: string;
  quotedHtml?: string;
  forward?: { messageId: string; attachmentId: string; filename: string; contentType: string }[];
};
export const emptyDraft = (): Draft => ({ mode: 'new', to: '', cc: '', bcc: '', subject: '', text: '' });

const MAX_BYTES = 15 * 1024 * 1024;

type Props = {
  draft: Draft; onChange: (draft: Draft) => void; onClose: () => void; onSent: () => void;
  templates: Template[]; signature: string;
  inline?: boolean; // réponse sous la conversation, sinon fenêtre flottante
};

export default function Composer({ draft, onChange, onClose, onSent, templates, signature, inline }: Props) {
  const [files, setFiles] = useState<File[]>([]);
  const [withSignature, setWithSignature] = useState(true);
  const [showCopy, setShowCopy] = useState(Boolean(draft.cc || draft.bcc));
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [wide, setWide] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const patch = (value: Partial<Draft>) => onChange({ ...draft, ...value });

  const addFiles = (list: FileList | null) => {
    const next = [...files, ...Array.from(list ?? [])];
    if (next.reduce((total, f) => total + f.size, 0) > MAX_BYTES) { setError('15 Mo de pièces jointes maximum.'); return; }
    setError(''); setFiles(next);
  };

  const send = async () => {
    if (!draft.to.trim() || !draft.subject.trim() || !draft.text.trim()) { setError('Destinataire, objet et message sont obligatoires.'); return; }
    setSending(true); setError('');
    try {
      const attachments = await Promise.all(files.map(async f => ({ filename: f.name, contentType: f.type || 'application/octet-stream', contentBase64: await toBase64(f) })));
      const payload: Partial<Draft> = { ...draft };
      delete payload.mode;
      const r = await call<{ success: boolean }>({ action: 'send', ...payload, attachments, signature: withSignature && Boolean(signature) });
      if (r.error) setError(r.error); else onSent();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  };

  const close = () => { if (draft.text.trim() && !confirmClose) setConfirmClose(true); else onClose(); };
  const line = (key: 'to' | 'cc' | 'bcc' | 'subject', label: string) => (
    <label className="flex items-center gap-2 border-b border-slate-100 px-4 py-1.5 text-sm">
      <span className="w-12 flex-shrink-0 text-slate-400">{label}</span>
      <input value={draft[key]} onChange={e => patch({ [key]: e.target.value })} autoFocus={key === 'to' && !draft.to} dir="auto" className="min-w-0 flex-1 bg-transparent py-1 text-slate-900 focus:outline-none" />
      {key === 'to' && !showCopy && <button type="button" onClick={() => setShowCopy(true)} className="text-xs text-slate-400 hover:text-slate-900">Cc Cci</button>}
    </label>
  );
  const title = { new: 'Nouveau message', reply: 'Répondre', replyAll: 'Répondre à tous', forward: 'Transférer' }[draft.mode];

  const body = (
    <div className={`flex flex-col overflow-hidden border border-slate-200 bg-white ${inline ? 'rounded-2xl shadow-sm' : 'max-h-[85vh] w-full rounded-t-2xl shadow-2xl'}`}
      onDragOver={e => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); }} onDrop={e => { if (e.dataTransfer.files.length) { e.preventDefault(); addFiles(e.dataTransfer.files); } }}>
      <header className="flex items-center gap-1 border-b border-slate-200 bg-slate-50 px-4 py-2">
        <h3 className="flex-1 truncate text-sm font-semibold text-slate-900">{title}</h3>
        {!inline && <button type="button" onClick={() => setWide(w => !w)} aria-label="Agrandir ou réduire" className="hidden rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 sm:block">{wide ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}</button>}
        <button type="button" onClick={close} aria-label="Fermer" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200"><X className="h-4 w-4" /></button>
      </header>
      {confirmClose && (
        <div className="flex items-center gap-2 bg-amber-50 px-4 py-2 text-sm text-amber-800">
          <span className="flex-1">Abandonner ce message ?</span>
          <button type="button" onClick={onClose} className="font-semibold">Abandonner</button>
          <button type="button" onClick={() => setConfirmClose(false)} className="text-slate-600">Continuer</button>
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto">
        {line('to', 'À')}
        {showCopy && <>{line('cc', 'Cc')}{line('bcc', 'Cci')}</>}
        {line('subject', 'Objet')}
        <textarea value={draft.text} onChange={e => patch({ text: e.target.value })} autoFocus={Boolean(draft.to)} rows={inline ? 7 : wide ? 18 : 10} dir="auto" placeholder="Votre message…" aria-label="Message"
          className="block w-full resize-y px-4 py-3 text-sm leading-relaxed text-slate-900 focus:outline-none" />
        {withSignature && signature && <p className="whitespace-pre-wrap px-4 pb-3 text-xs text-slate-400">{signature}</p>}
        {draft.quotedHtml && (
          <p className="flex items-center gap-2 px-4 pb-3 text-xs text-slate-400">Le message d'origine sera cité.<button type="button" onClick={() => patch({ quotedHtml: '' })} className="underline">Retirer</button></p>
        )}
        {(files.length > 0 || draft.forward?.length) ? (
          <ul className="flex flex-wrap gap-2 px-4 pb-3">
            {draft.forward?.map(f => <li key={f.attachmentId} className="flex items-center gap-1.5 rounded-lg bg-slate-100 px-2 py-1 text-xs text-slate-700"><Paperclip className="h-3 w-3" />{f.filename}<button type="button" aria-label={`Retirer ${f.filename}`} onClick={() => patch({ forward: draft.forward?.filter(x => x !== f) })}><X className="h-3 w-3" /></button></li>)}
            {files.map((f, i) => <li key={`${f.name}-${i}`} className="flex items-center gap-1.5 rounded-lg bg-slate-100 px-2 py-1 text-xs text-slate-700"><Paperclip className="h-3 w-3" />{f.name} · {fileSize(f.size)}<button type="button" aria-label={`Retirer ${f.name}`} onClick={() => setFiles(files.filter((_, j) => j !== i))}><X className="h-3 w-3" /></button></li>)}
          </ul>
        ) : null}
      </div>
      {error && <p className="px-4 py-1 text-sm text-red-600">{error}</p>}
      <footer className="flex flex-wrap items-center gap-2 border-t border-slate-100 px-3 py-2.5">
        <button type="button" onClick={() => void send()} disabled={sending} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50">{sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}Envoyer</button>
        <RewriteButton text={draft.text} threadId={draft.threadId} onChange={text => patch({ text })} onError={setError} />
        <label title="Joindre des fichiers" className="cursor-pointer rounded-lg p-2 text-slate-500 hover:bg-slate-100"><Paperclip className="h-4 w-4" /><input type="file" multiple className="sr-only" onChange={e => { addFiles(e.target.files); e.target.value = ''; }} /></label>
        {templates.length > 0 && (
          <select value="" aria-label="Modèle" onChange={e => { const t = templates.find(x => x.id === e.target.value); if (t) patch({ subject: draft.subject || t.objet || t.titre, text: plainText(t.contenu) }); }} className="max-w-[150px] rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-600">
            <option value="">Modèle…</option>{templates.map(t => <option key={t.id} value={t.id}>{t.titre}</option>)}
          </select>
        )}
        {signature && <label className="ml-auto flex items-center gap-1.5 text-xs text-slate-500"><input type="checkbox" checked={withSignature} onChange={e => setWithSignature(e.target.checked)} />Signature</label>}
      </footer>
    </div>
  );

  if (inline) return body;
  return <div className={`fixed bottom-0 right-0 z-[1200] w-full sm:right-6 ${wide ? 'sm:w-[820px]' : 'sm:w-[560px]'}`}>{body}</div>;
}
