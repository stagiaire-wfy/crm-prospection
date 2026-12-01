import { useRef } from 'react';
import { Archive, Mail, MailOpen, Paperclip, Star, Trash2 } from 'lucide-react';
import { Label, Thread, nameOf, shortDate } from './api';
import { DRAG_TYPE } from './FolderTree';

type Props = {
  threads: Thread[]; labels: Label[]; folder: string; me: string; selected: Set<string>;
  onSelect: (ids: Set<string>) => void;
  onOpen: (thread: Thread) => void;
  onMenu: (ids: string[], x: number, y: number) => void;
  onStar: (thread: Thread) => void;
  onArchive: (ids: string[]) => void;
  onTrash: (ids: string[]) => void;
  onRead: (ids: string[], read: boolean) => void;
};

const groupOf = (iso: string | null) => {
  const d = new Date(iso ?? 0); const now = new Date();
  const days = Math.floor((new Date(now.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86_400_000);
  return days <= 0 ? "Aujourd'hui" : days === 1 ? 'Hier' : days < 7 ? '7 derniers jours' : d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() ? 'Ce mois-ci' : 'Plus ancien';
};

export default function ThreadList({ threads, labels, folder, me, selected, onSelect, onOpen, onMenu, onStar, onArchive, onTrash, onRead }: Props) {
  const anchor = useRef<string | null>(null);

  // Maj + clic sélectionne toute une plage.
  const check = (id: string, shift: boolean) => {
    const next = new Set(selected);
    const from = threads.findIndex(t => t.id === anchor.current); const to = threads.findIndex(t => t.id === id);
    if (shift && from >= 0) threads.slice(Math.min(from, to), Math.max(from, to) + 1).forEach(t => next.add(t.id));
    else if (next.has(id)) next.delete(id); else next.add(id);
    anchor.current = id;
    onSelect(next);
  };
  const targets = (id: string) => selected.has(id) ? [...selected] : [id];

  const drag = (e: React.DragEvent, id: string) => {
    const ids = targets(id);
    e.dataTransfer.setData(DRAG_TYPE, JSON.stringify(ids));
    e.dataTransfer.effectAllowed = 'move';
    const ghost = document.createElement('div');
    ghost.textContent = ids.length > 1 ? `${ids.length} conversations` : threads.find(t => t.id === id)?.subject ?? '1 conversation';
    ghost.style.cssText = 'position:fixed;top:-100px;left:0;max-width:260px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;background:#171717;color:#fff;padding:6px 12px;border-radius:999px;font:500 13px Inter,sans-serif';
    document.body.appendChild(ghost);
    e.dataTransfer.setDragImage(ghost, 10, 10);
    setTimeout(() => ghost.remove());
  };

  const who = (t: Thread) => {
    if (folder === 'SENT') return `À : ${nameOf(t.to)}`;
    const names = t.participants.map(p => me && p.toLowerCase().includes(me.toLowerCase()) ? 'moi' : nameOf(p));
    return [...new Set(names)].slice(-3).join(', ');
  };
  const quick = (title: string, action: () => void, icon: React.ReactNode) => (
    <button type="button" title={title} aria-label={title} onClick={e => { e.stopPropagation(); action(); }} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900">{icon}</button>
  );

  let previousGroup = '';
  return (
    <ul>
      {threads.map(t => {
        const group = groupOf(t.date); const header = group !== previousGroup; previousGroup = group;
        const tags = t.labelIds.filter(id => id !== folder).map(id => labels.find(l => l.id === id && l.type === 'user')).filter((l): l is Label => Boolean(l)).slice(0, 2);
        return (
          <li key={t.id}>
            {header && <p className="bg-white px-4 pb-1 pt-3 text-xs font-medium text-slate-400">{group}</p>}
            <div draggable onDragStart={e => drag(e, t.id)} onClick={() => onOpen(t)} role="button" tabIndex={0}
              onKeyDown={e => { if (e.key === 'Enter' && e.target === e.currentTarget) onOpen(t); }}
              onContextMenu={e => { e.preventDefault(); onMenu(targets(t.id), e.clientX, e.clientY); }}
              className={`group flex cursor-pointer select-none items-center gap-2 border-b border-slate-100 px-3 py-2.5 text-sm ${selected.has(t.id) ? 'bg-blue-50' : t.unread ? 'bg-white hover:bg-slate-50' : 'bg-slate-50/60 hover:bg-slate-100'}`}>
              <input type="checkbox" checked={selected.has(t.id)} aria-label={`Sélectionner ${t.subject}`} onClick={e => { e.stopPropagation(); check(t.id, e.shiftKey); }} onChange={() => undefined} className="h-4 w-4 flex-shrink-0 rounded border-slate-300" />
              <button type="button" aria-label={t.starred ? 'Ne plus suivre' : 'Suivre'} onClick={e => { e.stopPropagation(); onStar(t); }} className="flex-shrink-0 p-0.5">
                <Star className={`h-4 w-4 ${t.starred ? 'fill-amber-400 text-amber-400' : 'text-slate-300 hover:text-slate-500'}`} />
              </button>
              <span className={`h-1.5 w-1.5 flex-shrink-0 rounded-full ${t.unread ? 'bg-blue-500' : 'bg-transparent'}`} />
              <div className="flex min-w-0 flex-1 flex-col lg:flex-row lg:items-center lg:gap-3">
                <span className={`truncate lg:w-44 lg:flex-shrink-0 ${t.unread ? 'font-semibold text-slate-900' : 'text-slate-700'}`}>{who(t)}{t.count > 1 && <span className="ml-1 text-xs font-normal text-slate-400">{t.count}</span>}</span>
                <span className="flex min-w-0 flex-1 items-center gap-1.5">
                  {tags.map(l => <span key={l.id} className="max-w-[110px] flex-shrink-0 truncate rounded-md bg-slate-200/70 px-1.5 py-0.5 text-[11px] text-slate-600">{l.name.split('/').pop()}</span>)}
                  <span className="truncate"><span className={t.unread ? 'font-semibold text-slate-900' : 'text-slate-800'}>{t.subject}</span><span className="text-slate-400"> — {t.snippet}</span></span>
                </span>
              </div>
              {t.hasAttachment && <Paperclip className="h-3.5 w-3.5 flex-shrink-0 text-slate-400" />}
              <span className={`w-16 flex-shrink-0 text-right text-xs group-hover:hidden ${t.unread ? 'font-semibold text-slate-900' : 'text-slate-500'}`}>{shortDate(t.date)}</span>
              <span className="hidden flex-shrink-0 group-hover:flex">
                {folder !== 'TRASH' && t.labelIds.includes('INBOX') && quick('Archiver', () => onArchive(targets(t.id)), <Archive className="h-4 w-4" />)}
                {quick(t.unread ? 'Marquer comme lu' : 'Marquer comme non lu', () => onRead(targets(t.id), t.unread), t.unread ? <MailOpen className="h-4 w-4" /> : <Mail className="h-4 w-4" />)}
              </span>
              {folder !== 'TRASH' && quick('Mettre à la corbeille', () => onTrash(targets(t.id)), <Trash2 className="h-4 w-4" />)}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
