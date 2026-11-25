import { useEffect, useMemo, useRef, useState } from 'react';
import { Building2, CornerDownLeft, FileText, Receipt, Search, User, type LucideIcon } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { navSections, bottomItems } from '../navigation';

type Hit = { key: string; group: string; title: string; sub?: string; icon: LucideIcon; run: () => void };
const clean = (v: string) => v.replace(/[%,()]/g, ' ').trim();

// Recherche globale ouverte par Cmd+K (ou Ctrl+K) : contacts, clients, devis, factures et pages.
export default function CommandPalette({ open, onClose, isAdmin, onNavigate, onOpenContact }: { open: boolean; onClose: () => void; isAdmin: boolean; onNavigate: (page: string) => void; onOpenContact: (id: string) => void }) {
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<Hit[]>([]);
  const [cursor, setCursor] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  const pages = useMemo<Hit[]>(() => [...navSections.filter(s => !s.adminOnly || isAdmin).flatMap(s => s.items).filter(i => !i.adminOnly || isAdmin), ...bottomItems].map(i => ({
    key: `page-${i.id}`, group: 'Pages', title: i.label, icon: i.icon, run: () => onNavigate(i.id),
  })), [isAdmin, onNavigate]);

  useEffect(() => { if (open) { setQ(''); setRows([]); setCursor(0); setTimeout(() => input.current?.focus(), 30); } }, [open]);

  useEffect(() => {
    const term = clean(q);
    if (!open || term.length < 2) { setRows([]); return; }
    const id = setTimeout(async () => {
      const like = `%${term}%`;
      const [contacts, clients, devis, factures] = await Promise.all([
        supabase.from('contacts').select('id, prenom, nom, entreprise, ville').or(`nom.ilike.${like},prenom.ilike.${like},entreprise.ilike.${like},email.ilike.${like},telephone.ilike.${like}`).limit(6),
        isAdmin ? supabase.from('clients').select('id, prenom, nom, entreprise').or(`nom.ilike.${like},prenom.ilike.${like},entreprise.ilike.${like},email.ilike.${like}`).limit(6) : Promise.resolve({ data: [] as never[] }),
        isAdmin ? supabase.from('devis').select('id, numero, statut').ilike('numero', like).limit(4) : Promise.resolve({ data: [] as never[] }),
        isAdmin ? supabase.from('factures').select('id, numero, statut').ilike('numero', like).limit(4) : Promise.resolve({ data: [] as never[] }),
      ]);
      const out: Hit[] = [
        ...((contacts.data ?? []) as { id: string; prenom: string; nom: string; entreprise: string; ville: string }[]).map(c => ({ key: `c-${c.id}`, group: 'Contacts', title: c.entreprise || `${c.prenom} ${c.nom}`, sub: [c.entreprise ? `${c.prenom} ${c.nom}` : '', c.ville].filter(Boolean).join(' · '), icon: User, run: () => onOpenContact(c.id) })),
        ...((clients.data ?? []) as { id: string; prenom: string; nom: string; entreprise: string | null }[]).map(c => ({ key: `cl-${c.id}`, group: 'Clients', title: `${c.prenom} ${c.nom.toUpperCase()}`, sub: c.entreprise ?? undefined, icon: Building2, run: () => onNavigate(`adm:/clients/${c.id}`) })),
        ...((devis.data ?? []) as { id: string; numero: string; statut: string }[]).map(d => ({ key: `d-${d.id}`, group: 'Devis', title: d.numero, sub: d.statut, icon: FileText, run: () => onNavigate('adm:/devis') })),
        ...((factures.data ?? []) as { id: string; numero: string; statut: string }[]).map(f => ({ key: `f-${f.id}`, group: 'Factures', title: f.numero, sub: f.statut, icon: Receipt, run: () => onNavigate('adm:/factures') })),
      ];
      setRows(out); setCursor(0);
    }, 180);
    return () => clearTimeout(id);
  }, [q, open, isAdmin, onNavigate, onOpenContact]);

  const needle = clean(q).toLowerCase();
  const hits = useMemo(() => [...rows, ...pages.filter(p => !needle || p.title.toLowerCase().includes(needle)).slice(0, needle ? 4 : 8)], [rows, pages, needle]);
  const choose = (h?: Hit) => { if (!h) return; onClose(); h.run(); };

  if (!open) return null;
  let last = '';
  return (
    <div className="fixed inset-0 z-[1400] flex items-start justify-center bg-black/30 px-4 pt-[12vh]" onClick={onClose}>
      <div onClick={e => e.stopPropagation()} className="w-full max-w-xl overflow-hidden rounded-xl bg-white shadow-2xl ring-1 ring-slate-200">
        <div className="flex items-center gap-3 border-b border-slate-200 px-4">
          <Search className="h-4 w-4 text-slate-400" />
          <input ref={input} value={q} onChange={e => setQ(e.target.value)} placeholder="Rechercher un contact, un client, un devis, une page…" aria-label="Recherche globale"
            onKeyDown={e => { if (e.key === 'ArrowDown') { e.preventDefault(); setCursor(c => Math.min(hits.length - 1, c + 1)); } else if (e.key === 'ArrowUp') { e.preventDefault(); setCursor(c => Math.max(0, c - 1)); } else if (e.key === 'Enter') choose(hits[cursor]); else if (e.key === 'Escape') onClose(); }}
            className="h-12 flex-1 bg-transparent text-sm placeholder:text-slate-400 focus:outline-none" />
          <kbd className="rounded border border-slate-200 px-1.5 py-0.5 text-[10px] text-slate-400">Échap</kbd>
        </div>
        <ul className="max-h-[50vh] overflow-y-auto py-1.5">
          {hits.length === 0 && <li className="px-4 py-8 text-center text-sm text-slate-400">Aucun résultat</li>}
          {hits.map((h, i) => {
            const header = h.group !== last ? <p className="px-4 pb-1 pt-2.5 text-[11px] font-medium text-slate-400">{h.group}</p> : null; last = h.group;
            return (
              <li key={h.key}>{header}
                <button onClick={() => choose(h)} onMouseEnter={() => setCursor(i)} className={`flex w-full items-center gap-3 px-4 py-2 text-left ${cursor === i ? 'bg-slate-100' : ''}`}>
                  <h.icon className="h-4 w-4 flex-shrink-0 text-slate-400" />
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm text-slate-900">{h.title}</span>{h.sub && <span className="block truncate text-xs text-slate-400">{h.sub}</span>}</span>
                  {cursor === i && <CornerDownLeft className="h-3.5 w-3.5 text-slate-400" />}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
