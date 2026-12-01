import { supabase } from '../../lib/supabase';

export type Label = { id: string; name: string; type: 'system' | 'user'; unread: number; total: number; color?: string };
export type Thread = {
  id: string; count: number; subject: string; from: string; to: string; participants: string[]; snippet: string; date: string | null;
  unread: boolean; starred: boolean; hasAttachment: boolean; labelIds: string[];
  historyId?: string;
};

// Conversations déjà reçues : le serveur ne relit que celles qui ont changé (quota Gmail).
const threadCache = new Map<string, Thread>();
export const knownThreads = () => Object.fromEntries([...threadCache].slice(-300).map(([id, t]) => [id, t.historyId]));
export const mergeThreads = (rows: (Thread | { id: string; cached: true })[]) => rows
  .map(row => {
    if ('cached' in row) return threadCache.get(row.id);
    threadCache.delete(row.id);
    threadCache.set(row.id, row);
    return row;
  })
  .filter((t): t is Thread => Boolean(t))
  .sort((a, b) => String(b.date).localeCompare(String(a.date)));
export type Attachment = { id: string; filename: string; mimeType: string; size: number };
export type Message = {
  id: string; from: string; to: string; cc: string; replyTo: string; date: string | null; subject: string; messageId: string; references: string;
  html: string; text: string; snippet: string; unread: boolean; attachments: Attachment[];
};
export type Suggestion = { summary: string; needsReply: boolean; advice: string; variants: { label: string; text: string }[]; model: string };

export type Result<T> = T & { error?: string; code?: string };

export const call = async <T,>(body: Record<string, unknown>): Promise<Result<T>> => {
  const { data, error } = await supabase.functions.invoke('mailbox', { body });
  if (error) {
    let detail: { error?: string; code?: string } = {};
    try { detail = await (error as unknown as { context: Response }).context.json(); } catch { /* corps vide */ }
    return { error: detail.error || error.message, code: detail.code || 'error' } as Result<T>;
  }
  return data as Result<T>;
};

export const nameOf = (value: string) => value.replace(/<.*>/, '').replace(/"/g, '').trim() || addressOf(value);
export const addressOf = (value: string) => value.match(/<([^>]+)>/)?.[1] ?? value.trim();
export const splitAddresses = (value: string) => (value.match(/(?:"[^"]*"|<[^>]*>|[^,"<]+)+/g) ?? []).map(v => v.trim()).filter(Boolean);

export const shortDate = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso); const now = new Date();
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  if (d.getFullYear() === now.getFullYear()) return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: '2-digit' });
};
export const longDate = (iso: string | null) => iso ? new Date(iso).toLocaleString('fr-FR', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';

export const fileSize = (bytes: number) => bytes < 1024 ? `${bytes} o` : bytes < 1_048_576 ? `${Math.round(bytes / 1024)} Ko` : `${(bytes / 1_048_576).toFixed(1)} Mo`;

export const plainText = (html: string) => {
  if (!/<[a-z][\s\S]*>/i.test(html)) return html;
  const doc = new DOMParser().parseFromString(html.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li|h\d|tr)>/gi, '$&\n'), 'text/html');
  doc.querySelectorAll('style,script,head').forEach(node => node.remove());
  return (doc.body.textContent ?? '').replace(/\n{3,}/g, '\n\n').trim();
};

// ─── Dossiers ───
export const SYSTEM_FOLDERS = [
  { id: 'INBOX', name: 'Boîte de réception' },
  { id: 'STARRED', name: 'Suivis' },
  { id: 'SENT', name: 'Envoyés' },
  { id: 'ALL', name: 'Tous les messages' },
  { id: 'SPAM', name: 'Spam' },
  { id: 'TRASH', name: 'Corbeille' },
] as const;

export type TreeNode = { label: Label; name: string; depth: number; children: TreeNode[] };

// « Clients/Devis » devient le sous-dossier « Devis » de « Clients ».
export const buildTree = (labels: Label[]): TreeNode[] => {
  const users = labels.filter(l => l.type === 'user').sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  const nodes = new Map<string, TreeNode>();
  const roots: TreeNode[] = [];
  for (const label of users) {
    const parts = label.name.split('/');
    let parent: TreeNode | undefined; let cut = parts.length - 1;
    while (cut > 0 && !(parent = nodes.get(parts.slice(0, cut).join('/')))) cut--;
    const node: TreeNode = { label, name: parts.slice(parent ? cut : 0).join('/'), depth: parent ? parent.depth + 1 : 0, children: [] };
    nodes.set(label.name, node);
    (parent ? parent.children : roots).push(node);
  }
  return roots;
};
export const flattenTree = (nodes: TreeNode[]): TreeNode[] => nodes.flatMap(n => [n, ...flattenTree(n.children)]);

// ─── Filtres ───
export type Filters = {
  text: string; from: string; to: string; subject: string; period: 'any' | 'today' | '7d' | '30d' | 'month' | 'custom';
  after: string; before: string; unread: boolean; attachment: boolean; starred: boolean; everywhere: boolean;
};
export const NO_FILTERS: Filters = { text: '', from: '', to: '', subject: '', period: 'any', after: '', before: '', unread: false, attachment: false, starred: false, everywhere: false };

const seconds = (date: Date) => Math.floor(date.getTime() / 1000);
const term = (value: string) => `(${value.replace(/[(){}]/g, ' ').trim()})`;

// Traduit les filtres dans la syntaxe de recherche Gmail ; les dates sont prises à l'heure locale.
export const buildQuery = (f: Filters, now = new Date()) => {
  const q: string[] = [];
  if (f.text.trim()) q.push(f.text.trim());
  if (f.from.trim()) q.push(`from:${term(f.from)}`);
  if (f.to.trim()) q.push(`to:${term(f.to)}`);
  if (f.subject.trim()) q.push(`subject:${term(f.subject)}`);
  const day = (offset: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
  const since = f.period === 'today' ? day(0) : f.period === '7d' ? day(-6) : f.period === '30d' ? day(-29) : f.period === 'month' ? new Date(now.getFullYear(), now.getMonth(), 1) : null;
  if (since) q.push(`after:${seconds(since)}`);
  if (f.period === 'custom') {
    if (f.after) q.push(`after:${seconds(new Date(`${f.after}T00:00:00`))}`);
    if (f.before) { const end = new Date(`${f.before}T00:00:00`); end.setDate(end.getDate() + 1); q.push(`before:${seconds(end)}`); }
  }
  if (f.unread) q.push('is:unread');
  if (f.attachment) q.push('has:attachment');
  if (f.starred) q.push('is:starred');
  return q.join(' ');
};

// ─── Fichiers ───
export const toBase64 = (file: File) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
  reader.onerror = () => reject(new Error('Lecture du fichier impossible.'));
  reader.readAsDataURL(file);
});

// Toujours téléchargé, jamais ouvert dans l'application : une pièce jointe peut contenir du code.
export const downloadAttachment = async (messageId: string, attachment: Attachment) => {
  const r = await call<{ data: string }>({ action: 'attachment', messageId, attachmentId: attachment.id });
  if (r.error) return r.error;
  const bytes = Uint8Array.from(atob(r.data), c => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
  const link = document.createElement('a');
  link.href = url; link.download = attachment.filename; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return null;
};
