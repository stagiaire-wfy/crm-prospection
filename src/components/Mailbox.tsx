import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertOctagon, Archive, ArrowLeft, ChevronLeft, ChevronRight, Folder, FolderInput, FolderPlus, Inbox, Loader2, Mail, MailOpen, Maximize2, Menu as MenuIcon, Minimize2, Pencil, RefreshCw, Star, Tag, Trash2, Undo2, X, Check, MailCheck } from 'lucide-react';
import type { Template } from '../types/database';
import { Filters, Label, Message, NO_FILTERS, SYSTEM_FOLDERS, Thread, TreeNode, buildQuery, buildTree, call, flattenTree, knownThreads, mergeThreads } from './mail/api';
import FolderTree from './mail/FolderTree';
import FilterBar from './mail/FilterBar';
import ThreadList from './mail/ThreadList';
import Reader from './mail/Reader';
import Composer, { Draft, emptyDraft } from './mail/Composer';
import { Dialog, IconButton, Menu, MenuItem, MenuSeparator, inputClass } from './mail/ui';

type Status = { connected: boolean; email?: string; code?: string; error?: string };
type Change = { add?: string[]; remove?: string[] };
type Toast = { text: string; error?: boolean; undo?: () => void };
type MenuState =
  | { kind: 'threads'; view: 'main' | 'move' | 'tag'; ids: string[]; x: number; y: number }
  | { kind: 'label'; label: Label; x: number; y: number };
type DialogState =
  | { kind: 'create'; parent: string; moveIds?: string[] }
  | { kind: 'rename'; label: Label }
  | { kind: 'delete'; label: Label };

const FOLDER_NAMES = Object.fromEntries(SYSTEM_FOLDERS.map(f => [f.id, f.name]));
const isUserFolder = (id: string) => !(id in FOLDER_NAMES);

export default function Mailbox({ templates }: { templates: Template[] }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [labels, setLabels] = useState<Label[]>([]);
  const [folder, setFolder] = useState('INBOX');
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [pages, setPages] = useState<string[]>(['']);
  const [nextPage, setNextPage] = useState<string | null>(null);
  const [threads, setThreads] = useState<Thread[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [openThread, setOpenThread] = useState<Thread | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [dialogName, setDialogName] = useState('');
  const [dialogParent, setDialogParent] = useState('');
  const [toast, setToast] = useState<Toast | null>(null);
  const [compose, setCompose] = useState<Draft | null>(null);
  const [signature, setSignature] = useState('');
  const [sidebar, setSidebar] = useState(false);
  const [full, setFull] = useState(false);
  const listRequest = useRef(0);
  const openId = useRef<string | null>(null);

  const tree = useMemo(() => buildTree(labels), [labels]);
  const folders = useMemo(() => flattenTree(tree), [tree]);
  const page = pages[pages.length - 1];

  const loadLabels = useCallback(async () => {
    const r = await call<{ labels: Label[] }>({ action: 'labels' });
    if (!r.error) setLabels(r.labels ?? []);
  }, []);

  const load = useCallback(async (silent = false) => {
    const request = ++listRequest.current;
    if (!silent) setLoading(true);
    const everywhere = filters.everywhere && buildQuery(filters) !== '';
    const r = await call<{ threads: (Thread | { id: string; cached: true })[]; nextPageToken: string | null }>({ action: 'list', labelId: everywhere || folder === 'ALL' ? '' : folder, q: buildQuery(filters), pageToken: page || undefined, known: knownThreads() });
    if (request !== listRequest.current) return; // une demande plus récente a pris le relais
    setLoading(false);
    // L'actualisation automatique reste silencieuse quand Gmail demande de patienter.
    if (r.error) { if (!silent || r.code !== 'quota') setToast({ text: r.error, error: true }); return; }
    setThreads(mergeThreads(r.threads ?? [])); setNextPage(r.nextPageToken);
  }, [folder, filters, page]);

  const connect = useCallback(async () => {
    setStatus(null);
    const r = await call<{ connected: boolean; email: string; api?: number }>({ action: 'status' });
    if (r.error || !r.connected) { setStatus({ connected: false, code: r.code, error: r.error }); return; }
    // Une fonction trop ancienne renvoie des données incomplètes qui feraient planter la page.
    if ((r.api ?? 1) < 2) { setStatus({ connected: false, code: 'outdated' }); return; }
    setStatus({ connected: true, email: r.email });
    const s = await call<{ signature: string }>({ action: 'signature' });
    if (!s.error) setSignature(s.signature);
  }, []);

  useEffect(() => { void connect(); }, [connect]);
  useEffect(() => { if (status?.connected) { void load(); void loadLabels(); } }, [status?.connected, load, loadLabels]);

  // Actualisation automatique, seulement quand l'onglet est visible.
  useEffect(() => {
    if (!status?.connected) return;
    const timer = window.setInterval(() => { if (!document.hidden) { void load(true); void loadLabels(); } }, 60_000);
    return () => window.clearInterval(timer);
  }, [status?.connected, load, loadLabels]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), toast.error ? 9000 : 6000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const closeThread = () => { openId.current = null; setOpenThread(null); setMessages([]); };
  const goTo = (id: string) => { setFolder(id); setPages(['']); setSelected(new Set()); setSidebar(false); setThreads([]); closeThread(); };

  const nameOfFolder = (id: string) => FOLDER_NAMES[id] ?? labels.find(l => l.id === id)?.name ?? id;

  // ─── Actions sur les conversations ───
  const patchThreads = (ids: string[], change: Change) => {
    const apply = (t: Thread): Thread => {
      if (!ids.includes(t.id)) return t;
      const labelIds = [...new Set([...t.labelIds.filter(l => !change.remove?.includes(l)), ...(change.add ?? [])])];
      return { ...t, labelIds, unread: labelIds.includes('UNREAD'), starred: labelIds.includes('STARRED') };
    };
    setThreads(list => list.map(apply));
    setOpenThread(t => t && apply(t));
  };

  const run = async (body: Record<string, unknown>) => {
    const r = await call<{ success: boolean }>(body);
    if (r.error) { setToast({ text: r.error, error: true }); void load(true); return false; }
    return true;
  };

  const modify = async (ids: string[], change: Change) => {
    patchThreads(ids, change);
    const ok = await run({ action: 'modify', ids, ...change });
    void loadLabels();
    return ok;
  };

  // Retire les lignes de la vue, puis propose d'annuler.
  const leave = (ids: string[]) => {
    setThreads(list => list.filter(t => !ids.includes(t.id)));
    setSelected(new Set());
    if (openId.current && ids.includes(openId.current)) closeThread();
  };
  const count = (ids: string[]) => ids.length > 1 ? `${ids.length} conversations` : 'Conversation';
  const done = (text: string, undo: () => Promise<unknown>) => {
    setToast({ text, undo: () => { setToast(null); void undo().then(() => { void load(true); void loadLabels(); }); } });
    void loadLabels();
  };

  const trash = async (ids: string[]) => {
    leave(ids);
    if (await run({ action: 'trash', ids })) done(`${count(ids)} dans la corbeille`, () => run({ action: 'untrash', ids }));
  };

  const move = async (ids: string[], target: string) => {
    if (target === folder) return;
    if (target === 'TRASH') return trash(ids);
    if (target === 'STARRED') { if (await modify(ids, { add: ['STARRED'] })) setToast({ text: `${count(ids)} ajoutée aux suivis` }); return; }
    // « Déplacer » comme dans Gmail : le dossier cible est ajouté, l'emplacement actuel retiré.
    const add = target === 'ALL' ? [] : [target];
    const remove = [...new Set([...(isUserFolder(folder) || folder === 'SPAM' ? [folder] : []), ...(target !== 'INBOX' ? ['INBOX'] : []), ...(target === 'SPAM' ? [] : ['SPAM'])])].filter(id => !add.includes(id));
    // L'état précédent de chaque conversation permet une annulation exacte.
    const before = threads.filter(t => ids.includes(t.id)).map(t => ({ id: t.id, labelIds: t.labelIds }));
    const fromTrash = folder === 'TRASH';
    leave(ids);
    if (fromTrash && !await run({ action: 'untrash', ids })) return;
    if (!await run({ action: 'modify', ids, add, remove })) return;
    done(`${count(ids)} → ${nameOfFolder(target)}`, async () => {
      for (const item of before) {
        const restore = remove.filter(l => item.labelIds.includes(l));
        const drop = add.filter(l => !item.labelIds.includes(l));
        if (restore.length || drop.length) await run({ action: 'modify', ids: [item.id], add: restore, remove: drop });
      }
      if (fromTrash) await run({ action: 'trash', ids });
    });
  };

  const archive = async (ids: string[]) => {
    if (folder === 'INBOX') leave(ids); else patchThreads(ids, { remove: ['INBOX'] });
    setSelected(new Set());
    if (await run({ action: 'modify', ids, remove: ['INBOX'] })) done(`${count(ids)} archivée`, () => run({ action: 'modify', ids, add: ['INBOX'] }));
  };

  const markRead = (ids: string[], read: boolean) => void modify(ids, read ? { remove: ['UNREAD'] } : { add: ['UNREAD'] });
  const restore = async (ids: string[]) => { leave(ids); if (await run({ action: 'untrash', ids })) { await run({ action: 'modify', ids, add: ['INBOX'] }); setToast({ text: `${count(ids)} restaurée` }); void loadLabels(); } };

  const open = async (thread: Thread) => {
    openId.current = thread.id; setOpenThread(thread); setMessages([]); setSelected(new Set());
    const r = await call<{ messages: Message[] }>({ action: 'thread', id: thread.id });
    if (openId.current !== thread.id) return;
    if (r.error) { setToast({ text: r.error, error: true }); closeThread(); return; }
    setMessages(r.messages ?? []);
    if (thread.unread) markRead([thread.id], true);
  };

  // ─── Dossiers ───
  const openDialog = (state: DialogState) => {
    setMenu(null); setDialog(state);
    setDialogParent(state.kind === 'create' ? state.parent : '');
    setDialogName(state.kind === 'rename' ? state.label.name : '');
  };

  const confirmDialog = async () => {
    const current = dialog; if (!current) return;
    setDialog(null);
    if (current.kind === 'create') {
      const r = await call<{ id: string; name: string }>({ action: 'label_create', name: [dialogParent, dialogName].filter(Boolean).join('/') });
      if (r.error) { setToast({ text: r.error, error: true }); return; }
      setLabels(list => [...list, { id: r.id, name: r.name, type: 'user', unread: 0, total: 0 }]);
      if (current.moveIds) await move(current.moveIds, r.id); else setToast({ text: `Dossier « ${r.name} » créé` });
      return;
    }
    const ok = await run({ action: current.kind === 'rename' ? 'label_rename' : 'label_delete', id: current.label.id, name: dialogName });
    await loadLabels();
    if (!ok) return;
    if (current.kind === 'delete' && folder === current.label.id) goTo('INBOX'); else void load(true);
    setToast({ text: current.kind === 'rename' ? 'Dossier renommé' : 'Dossier supprimé. Les mails sont conservés.' });
  };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (menu || dialog || target.closest('input,textarea,select')) return;
      const ids = selected.size ? [...selected] : openThread ? [openThread.id] : [];
      if (e.key === 'Escape') { if (selected.size) setSelected(new Set()); else if (openThread) closeThread(); else setFull(false); }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && ids.length && folder !== 'TRASH') { e.preventDefault(); void trash(ids); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  // ─── Écrans de connexion ───
  if (status && !status.connected) {
    if (status.code === 'quota') {
      return (
        <div className="mx-auto max-w-xl rounded-xl border border-slate-200 bg-white p-8 text-center">
          <h2 className="text-lg font-semibold text-slate-900">Gmail demande de patienter</h2>
          <p className="mt-2 text-sm text-slate-500">{status.error}</p>
          <button onClick={() => void connect()} className="mt-6 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"><RefreshCw className="h-4 w-4" />Réessayer</button>
        </div>
      );
    }
    if (status.code === 'outdated') {
      return (
        <div className="mx-auto max-w-xl rounded-xl border border-slate-200 bg-white p-8 text-center">
          <h2 className="text-lg font-semibold text-slate-900">Mise à jour du serveur nécessaire</h2>
          <p className="mt-2 text-sm text-slate-500">La fonction <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">mailbox</code> en ligne sur Supabase est plus ancienne que cette interface. Déployez-la, puis vérifiez à nouveau.</p>
          <button onClick={() => void connect()} className="mt-6 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"><RefreshCw className="h-4 w-4" />Vérifier à nouveau</button>
        </div>
      );
    }
    const scope = status.code === 'missing_scope';
    return (
      <div className="mx-auto max-w-xl rounded-xl border border-slate-200 bg-white p-8 text-center">
        <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-slate-100"><Inbox className="h-5 w-5 text-slate-500" /></div>
        <h2 className="text-lg font-semibold text-slate-900">Connectez votre boîte mail</h2>
        <p className="mt-2 text-sm text-slate-500">{scope
          ? "L'autorisation Gmail est absente, expirée ou insuffisante pour lire et classer les messages."
          : 'Lisez, classez et envoyez vos mails Gmail directement depuis le CRM.'}</p>
        <p className="mt-4 text-sm text-slate-600">Pour autoriser la boîte, lancez <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">node scripts/gmail-autoriser.mjs</code> dans le projet.</p>
        {status.error && <p className="mt-5 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">{status.error}</p>}
        <button onClick={() => void connect()} className="mt-6 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"><RefreshCw className="h-4 w-4" />Vérifier la connexion</button>
      </div>
    );
  }
  if (!status) return <div className="flex h-64 items-center justify-center"><Loader2 className="h-5 w-5 animate-spin text-slate-400" /></div>;

  // ─── Barre d'actions (sélection ou conversation ouverte) ───
  const targets = openThread ? [openThread.id] : [...selected];
  const chosen = openThread ? [openThread] : threads.filter(t => selected.has(t.id));
  const anyUnread = chosen.some(t => t.unread);
  const menuAt = (view: 'move' | 'tag') => (e: React.MouseEvent) => { const box = e.currentTarget.getBoundingClientRect(); setMenu({ kind: 'threads', view, ids: targets, x: box.left, y: box.bottom + 4 }); };

  const actions = (
    <>
      {folder === 'TRASH'
        ? <IconButton title="Restaurer" onClick={() => void restore(targets)}><Undo2 className="h-4 w-4" /></IconButton>
        : <>
          <IconButton title="Archiver" onClick={() => void archive(targets)}><Archive className="h-4 w-4" /></IconButton>
          <button type="button" onClick={() => void trash(targets)} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" />Corbeille</button>
        </>}
      <button type="button" onClick={menuAt('move')} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"><FolderInput className="h-4 w-4" />Déplacer vers…</button>
      <IconButton title="Ajouter à un dossier sans déplacer" onClick={menuAt('tag')}><Tag className="h-4 w-4" /></IconButton>
      <IconButton title={anyUnread ? 'Marquer comme lu' : 'Marquer comme non lu'} onClick={() => { markRead(targets, anyUnread); if (openThread && !anyUnread) closeThread(); }}>{anyUnread ? <MailOpen className="h-4 w-4" /> : <Mail className="h-4 w-4" />}</IconButton>
      <IconButton title="Signaler comme spam" onClick={() => void move(targets, 'SPAM')}><AlertOctagon className="h-4 w-4" /></IconButton>
    </>
  );

  const allChecked = threads.length > 0 && selected.size === threads.length;

  // ─── Contenu du menu contextuel ───
  const menuContent = () => {
    if (!menu) return null;
    if (menu.kind === 'label') {
      return (<>
        <MenuItem icon={<FolderPlus className="h-4 w-4" />} onClick={() => openDialog({ kind: 'create', parent: menu.label.name })}>Nouveau sous-dossier</MenuItem>
        <MenuItem icon={<Pencil className="h-4 w-4" />} onClick={() => openDialog({ kind: 'rename', label: menu.label })}>Renommer</MenuItem>
        <MenuSeparator />
        <MenuItem danger icon={<Trash2 className="h-4 w-4" />} onClick={() => openDialog({ kind: 'delete', label: menu.label })}>Supprimer le dossier</MenuItem>
      </>);
    }
    const { ids, view } = menu;
    const items = threads.filter(t => ids.includes(t.id));
    if (openThread && ids.includes(openThread.id) && !items.length) items.push(openThread);
    const close = (action: () => void) => () => { setMenu(null); action(); };

    if (view !== 'main') {
      const has = (id: string) => items.length > 0 && items.every(t => t.labelIds.includes(id));
      const row = (node: TreeNode) => (
        <MenuItem key={node.label.id} indent={node.depth} icon={<Folder className="h-4 w-4 flex-shrink-0 text-slate-400" />}
          trailing={view === 'tag' && has(node.label.id) ? <Check className="h-4 w-4" /> : null}
          onClick={close(() => view === 'move' ? void move(ids, node.label.id) : void modify(ids, has(node.label.id) ? { remove: [node.label.id] } : { add: [node.label.id] }))}>{node.name}</MenuItem>
      );
      return (<>
        <p className="px-2.5 py-1 text-xs font-medium text-slate-400">{view === 'move' ? 'Déplacer vers' : 'Ajouter / retirer un dossier'}</p>
        {view === 'move' && folder !== 'INBOX' && <MenuItem icon={<Inbox className="h-4 w-4" />} onClick={close(() => void move(ids, 'INBOX'))}>Boîte de réception</MenuItem>}
        {folders.map(row)}
        <MenuSeparator />
        <MenuItem icon={<FolderPlus className="h-4 w-4" />} onClick={() => openDialog({ kind: 'create', parent: '', moveIds: ids })}>Nouveau dossier…</MenuItem>
      </>);
    }

    const single = ids.length === 1 ? items[0] : undefined;
    const unread = items.some(t => t.unread);
    const starred = items.every(t => t.starred);
    return (<>
      {ids.length > 1 && <p className="px-2.5 py-1 text-xs font-medium text-slate-400">{ids.length} conversations</p>}
      {single && <MenuItem icon={<MailCheck className="h-4 w-4" />} onClick={close(() => void open(single))}>Ouvrir</MenuItem>}
      <MenuItem icon={<FolderInput className="h-4 w-4" />} trailing={<ChevronRight className="h-4 w-4 text-slate-400" />} onClick={() => setMenu({ ...menu, view: 'move' })}>Déplacer vers…</MenuItem>
      <MenuItem icon={<Tag className="h-4 w-4" />} trailing={<ChevronRight className="h-4 w-4 text-slate-400" />} onClick={() => setMenu({ ...menu, view: 'tag' })}>Ajouter à un dossier…</MenuItem>
      <MenuItem icon={<FolderPlus className="h-4 w-4" />} onClick={() => openDialog({ kind: 'create', parent: '', moveIds: ids })}>Nouveau dossier…</MenuItem>
      <MenuSeparator />
      <MenuItem icon={unread ? <MailOpen className="h-4 w-4" /> : <Mail className="h-4 w-4" />} onClick={close(() => markRead(ids, unread))}>{unread ? 'Marquer comme lu' : 'Marquer comme non lu'}</MenuItem>
      <MenuItem icon={<Star className="h-4 w-4" />} onClick={close(() => void modify(ids, starred ? { remove: ['STARRED'] } : { add: ['STARRED'] }))}>{starred ? 'Ne plus suivre' : 'Suivre'}</MenuItem>
      {folder !== 'TRASH' && <MenuItem icon={<Archive className="h-4 w-4" />} onClick={close(() => void archive(ids))}>Archiver</MenuItem>}
      {folder === 'SPAM'
        ? <MenuItem icon={<Inbox className="h-4 w-4" />} onClick={close(() => void move(ids, 'INBOX'))}>Ce n'est pas du spam</MenuItem>
        : <MenuItem icon={<AlertOctagon className="h-4 w-4" />} onClick={close(() => void move(ids, 'SPAM'))}>Signaler comme spam</MenuItem>}
      <MenuSeparator />
      {folder === 'TRASH'
        ? <MenuItem icon={<Undo2 className="h-4 w-4" />} onClick={close(() => void restore(ids))}>Restaurer</MenuItem>
        : <MenuItem danger icon={<Trash2 className="h-4 w-4" />} onClick={close(() => void trash(ids))}>Mettre à la corbeille</MenuItem>}
    </>);
  };

  const chips = openThread && openThread.labelIds.map(id => labels.find(l => l.id === id && l.type === 'user')).filter((l): l is Label => Boolean(l)).map(l => (
    <span key={l.id} className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-600">{l.name}
      <button type="button" aria-label={`Retirer de ${l.name}`} onClick={() => void modify([openThread.id], { remove: [l.id] })}><X className="h-3 w-3" /></button>
    </span>
  ));

  return (
    <div className={full ? 'fixed inset-0 z-[1100] flex bg-white' : 'relative flex h-[calc(100vh-13rem)] min-h-[560px] overflow-clip rounded-xl border border-slate-200 bg-white'}>
      {/* Dossiers */}
      {sidebar && <div className="absolute inset-0 z-10 bg-black/20 md:hidden" onClick={() => setSidebar(false)} />}
      <div className={`${sidebar ? 'absolute inset-y-0 left-0 z-20 shadow-xl' : 'hidden'} w-60 flex-shrink-0 border-r border-slate-200 md:static md:block md:shadow-none xl:w-64`}>
        <FolderTree labels={labels} tree={tree} current={folder} onSelect={goTo} onDropThreads={(target, ids) => void move(ids, target)}
          onLabelMenu={(label, x, y) => setMenu({ kind: 'label', label, x, y })} onNewFolder={() => openDialog({ kind: 'create', parent: '' })}
          onCompose={() => { setCompose(c => c ?? emptyDraft()); setSidebar(false); }} />
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        {!openThread && <FilterBar value={filters} onChange={f => { setFilters(f); setPages(['']); setSelected(new Set()); }} />}

        {/* Barre d'outils */}
        <div className="flex min-h-[48px] flex-wrap items-center gap-1 border-b border-slate-200 px-2 py-1">
          <span className="md:hidden"><IconButton title="Dossiers" onClick={() => setSidebar(true)}><MenuIcon className="h-4 w-4" /></IconButton></span>
          {openThread ? <>
            <IconButton title="Retour à la liste" onClick={closeThread}><ArrowLeft className="h-4 w-4" /></IconButton>
            {actions}
          </> : <>
            <input type="checkbox" checked={allChecked} ref={node => { if (node) node.indeterminate = selected.size > 0 && !allChecked; }} onChange={() => setSelected(allChecked ? new Set() : new Set(threads.map(t => t.id)))} aria-label="Tout sélectionner" className="ml-1.5 mr-2 h-4 w-4 rounded border-slate-300" />
            {selected.size > 0 ? <>
              <span className="mr-1 text-sm font-semibold text-slate-900">{selected.size} sélectionnée{selected.size > 1 ? 's' : ''}</span>
              {actions}
              <IconButton title="Annuler la sélection" onClick={() => setSelected(new Set())}><X className="h-4 w-4" /></IconButton>
            </> : <>
              <IconButton title="Actualiser" onClick={() => { void load(); void loadLabels(); }}><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /></IconButton>
              <span className="truncate text-sm font-semibold text-slate-900">{nameOfFolder(folder)}</span>
              <span className="hidden truncate text-xs text-slate-400 lg:inline">· {status.email}</span>
            </>}
          </>}
          <span className="ml-auto flex items-center">
            {!openThread && <>
              <IconButton title="Page précédente" disabled={pages.length === 1} onClick={() => { setPages(p => p.slice(0, -1)); setSelected(new Set()); }}><ChevronLeft className="h-4 w-4" /></IconButton>
              <span className="text-xs text-slate-400">Page {pages.length}</span>
              <IconButton title="Page suivante" disabled={!nextPage} onClick={() => { if (nextPage) { setPages(p => [...p, nextPage]); setSelected(new Set()); } }}><ChevronRight className="h-4 w-4" /></IconButton>
            </>}
            <IconButton title={full ? 'Quitter le plein écran' : 'Plein écran'} onClick={() => setFull(f => !f)}>{full ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}</IconButton>
          </span>
        </div>

        {/* Liste ou conversation */}
        <div className="min-h-0 flex-1 overflow-y-auto">
          {openThread ? (
            messages.length === 0
              ? <Loader2 className="mx-auto mt-16 h-5 w-5 animate-spin text-slate-400" />
              : <Reader key={openThread.id} threadId={openThread.id} messages={messages} me={status.email ?? ''} templates={templates.filter(t => t.type === 'Email')} signature={signature} labelChips={chips}
                  onError={text => setToast({ text, error: true })}
                  onSent={() => { setToast({ text: 'Message envoyé' }); void open({ ...openThread, unread: false }); void load(true); }} />
          ) : loading && threads.length === 0 ? (
            <Loader2 className="mx-auto mt-16 h-5 w-5 animate-spin text-slate-400" />
          ) : threads.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-20 text-sm text-slate-400"><Inbox className="h-6 w-6" />Aucune conversation.</div>
          ) : (
            <ThreadList threads={threads} labels={labels} folder={folder} me={status.email ?? ''} selected={selected} onSelect={setSelected} onOpen={t => void open(t)}
              onMenu={(ids, x, y) => setMenu({ kind: 'threads', view: 'main', ids, x, y })}
              onStar={t => void modify([t.id], t.starred ? { remove: ['STARRED'] } : { add: ['STARRED'] })}
              onArchive={ids => void archive(ids)} onTrash={ids => void trash(ids)} onRead={markRead} />
          )}
        </div>
      </div>

      {menu && <Menu x={menu.x} y={menu.y} onClose={() => setMenu(null)}>{menuContent()}</Menu>}

      {dialog?.kind === 'create' && (
        <Dialog title="Nouveau dossier" confirmLabel={dialog.moveIds ? 'Créer et déplacer' : 'Créer'} disabled={!dialogName.trim()} onClose={() => setDialog(null)} onConfirm={() => void confirmDialog()}>
          <input autoFocus value={dialogName} onChange={e => setDialogName(e.target.value)} placeholder="Nom du dossier" aria-label="Nom du dossier" className={inputClass} />
          <label className="block text-xs text-slate-500">Dans
            <select value={dialogParent} onChange={e => setDialogParent(e.target.value)} className={`${inputClass} mt-1`}>
              <option value="">Aucun (dossier principal)</option>
              {folders.map(n => <option key={n.label.id} value={n.label.name}>{n.label.name}</option>)}
            </select>
          </label>
        </Dialog>
      )}
      {dialog?.kind === 'rename' && (
        <Dialog title="Renommer le dossier" confirmLabel="Renommer" disabled={!dialogName.trim()} onClose={() => setDialog(null)} onConfirm={() => void confirmDialog()}>
          <input autoFocus value={dialogName} onChange={e => setDialogName(e.target.value)} aria-label="Nom du dossier" className={inputClass} />
          <p className="text-xs text-slate-500">Utilisez « / » pour le ranger dans un autre dossier, par exemple Clients/Devis.</p>
        </Dialog>
      )}
      {dialog?.kind === 'delete' && (
        <Dialog danger title="Supprimer ce dossier ?" confirmLabel="Supprimer" onClose={() => setDialog(null)} onConfirm={() => void confirmDialog()}>
          <p>« {dialog.label.name} »{folders.some(n => n.label.name.startsWith(`${dialog.label.name}/`)) ? ' et ses sous-dossiers seront supprimés' : ' sera supprimé'} (aussi dans Gmail). Les mails qu'il contient sont conservés.</p>
        </Dialog>
      )}

      {compose && <Composer draft={compose} onChange={setCompose} onClose={() => setCompose(null)} onSent={() => { setCompose(null); setToast({ text: 'Message envoyé' }); void load(true); }} templates={templates.filter(t => t.type === 'Email')} signature={signature} />}

      {toast && (
        <div role="status" className={`fixed bottom-6 left-1/2 z-[1500] flex max-w-[90vw] -translate-x-1/2 items-center gap-3 rounded-xl px-4 py-2.5 text-sm text-white shadow-xl ${toast.error ? 'bg-red-600' : 'bg-slate-900'}`}>
          <span>{toast.text}</span>
          {toast.undo && <button type="button" onClick={toast.undo} className="font-semibold underline">Annuler</button>}
          <button type="button" aria-label="Fermer" onClick={() => setToast(null)}><X className="h-4 w-4" /></button>
        </div>
      )}
    </div>
  );
}
