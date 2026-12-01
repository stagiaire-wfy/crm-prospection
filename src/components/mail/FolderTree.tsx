import { useRef, useState } from 'react';
import { AlertOctagon, ChevronRight, Folder, FolderPlus, Inbox, Mails, MoreHorizontal, PenSquare, Send, Star, Trash2 } from 'lucide-react';
import { Label, SYSTEM_FOLDERS, TreeNode } from './api';

const ICONS = { INBOX: Inbox, STARRED: Star, SENT: Send, ALL: Mails, SPAM: AlertOctagon, TRASH: Trash2 };
export const DRAG_TYPE = 'application/x-mail-threads';

type Props = {
  labels: Label[]; tree: TreeNode[]; current: string;
  onSelect: (id: string) => void;
  onDropThreads: (folderId: string, threadIds: string[]) => void;
  onLabelMenu: (label: Label, x: number, y: number) => void;
  onNewFolder: () => void;
  onCompose: () => void;
};

export default function FolderTree({ labels, tree, current, onSelect, onDropThreads, onLabelMenu, onNewFolder, onCompose }: Props) {
  const [closed, setClosed] = useState<Set<string>>(() => new Set(JSON.parse(localStorage.getItem('mail.closed') || '[]')));
  const [over, setOver] = useState<string | null>(null);
  const hover = useRef<number>();

  const toggle = (id: string, open?: boolean) => setClosed(previous => {
    const next = new Set(previous);
    if (open ?? next.has(id)) next.delete(id); else next.add(id);
    localStorage.setItem('mail.closed', JSON.stringify([...next]));
    return next;
  });

  // Zone de dépôt ; un dossier replié s'ouvre si l'on s'attarde dessus.
  const dropZone = (id: string, droppable = true) => !droppable ? {} : {
    onDragOver: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes(DRAG_TYPE)) return;
      e.preventDefault(); e.dataTransfer.dropEffect = 'move';
      if (over !== id) {
        setOver(id);
        window.clearTimeout(hover.current);
        hover.current = window.setTimeout(() => toggle(id, true), 700);
      }
    },
    onDragLeave: (e: React.DragEvent) => {
      if (e.currentTarget.contains(e.relatedTarget as Node)) return;
      window.clearTimeout(hover.current); setOver(o => o === id ? null : o);
    },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault(); window.clearTimeout(hover.current); setOver(null);
      const raw = e.dataTransfer.getData(DRAG_TYPE);
      if (raw) onDropThreads(id, JSON.parse(raw));
    },
  };

  const rowClass = (id: string) => `group flex w-full items-center rounded-lg pr-1 text-sm ${over === id ? 'bg-blue-100 ring-1 ring-blue-400' : current === id ? 'bg-slate-200/70 font-medium text-slate-900' : 'text-slate-700 hover:bg-slate-100'}`;

  const node = (item: TreeNode) => (
    <li key={item.label.id}>
      <div className={rowClass(item.label.id)} style={{ paddingLeft: item.depth * 14 }} {...dropZone(item.label.id)}
        onContextMenu={e => { e.preventDefault(); onLabelMenu(item.label, e.clientX, e.clientY); }}>
        <button type="button" onClick={() => toggle(item.label.id)} aria-label={closed.has(item.label.id) ? 'Déplier' : 'Replier'} className={`p-1 text-slate-400 ${item.children.length ? '' : 'invisible'}`}>
          <ChevronRight className={`h-3.5 w-3.5 transition-transform ${closed.has(item.label.id) ? '' : 'rotate-90'}`} />
        </button>
        <button type="button" onClick={() => onSelect(item.label.id)} title={item.label.name} className="flex min-w-0 flex-1 items-center gap-2 py-1.5 text-left">
          <Folder className="h-4 w-4 flex-shrink-0 text-slate-400" style={item.label.color ? { color: item.label.color, fill: item.label.color } : undefined} />
          <span className="truncate">{item.name}</span>
        </button>
        {item.label.unread > 0 && <span className="px-1 text-xs font-semibold text-slate-600 group-hover:hidden">{item.label.unread}</span>}
        <button type="button" aria-label={`Options du dossier ${item.name}`} onClick={e => onLabelMenu(item.label, e.clientX, e.clientY)} className="hidden rounded p-1 text-slate-400 hover:bg-slate-200 group-hover:block"><MoreHorizontal className="h-3.5 w-3.5" /></button>
      </div>
      {item.children.length > 0 && !closed.has(item.label.id) && <ul>{item.children.map(node)}</ul>}
    </li>
  );

  return (
    <nav className="flex h-full min-h-0 flex-col gap-3 bg-slate-50 p-2.5">
      <button type="button" onClick={onCompose} className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-3 py-2.5 text-sm font-medium text-white hover:bg-slate-800"><PenSquare className="h-4 w-4" />Nouveau message</button>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <ul className="space-y-0.5">
          {SYSTEM_FOLDERS.map(folder => {
            const Icon = ICONS[folder.id];
            const unread = ['INBOX', 'SPAM'].includes(folder.id) ? labels.find(l => l.id === folder.id)?.unread ?? 0 : 0;
            return (
              <li key={folder.id}>
                <div className={rowClass(folder.id)} {...dropZone(folder.id, folder.id !== 'SENT')}>
                  <button type="button" onClick={() => onSelect(folder.id)} className="flex min-w-0 flex-1 items-center gap-2.5 px-2 py-1.5 text-left"><Icon className="h-4 w-4 flex-shrink-0 text-slate-500" /><span className="truncate">{folder.name}</span></button>
                  {unread > 0 && <span className="px-1.5 text-xs font-semibold text-slate-600">{unread}</span>}
                </div>
              </li>
            );
          })}
        </ul>
        <div className="mb-1 mt-4 flex items-center justify-between pl-2">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Dossiers</p>
          <button type="button" onClick={onNewFolder} title="Nouveau dossier" aria-label="Nouveau dossier" className="rounded-md p-1 text-slate-500 hover:bg-slate-200"><FolderPlus className="h-4 w-4" /></button>
        </div>
        <ul className="space-y-0.5">{tree.map(node)}</ul>
        {tree.length === 0 && <p className="px-2 text-xs text-slate-400">Aucun dossier pour l'instant.</p>}
      </div>
    </nav>
  );
}
