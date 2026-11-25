import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Calendar, Check, Plus, Search, User, X } from 'lucide-react';
import { dateKeyInTimezone } from '../lib/timezone';
import type { Contact, Tache } from '../types/database';

export type TaskForm = { contact_id: string; titre: string; description: string; date_echeance: string; statut: Tache['statut'] };

const addDays = (key: string, n: number) => { const d = new Date(`${key}T12:00:00`); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const nextMonday = (key: string) => { const d = new Date(`${key}T12:00:00`); const add = ((8 - d.getDay()) % 7) || 7; return addDays(key, add); };
const TIMES = ['09:00', '12:00', '14:00', '17:00'];

// Fenêtre de création / modification d'une tâche : on tape, on choisit une échéance en un clic, on valide.
export default function TaskDialog({ editing, form, setForm, contacts, timezone, onSubmit, onClose }: {
  editing: boolean; form: TaskForm; setForm: (f: TaskForm) => void; contacts: Contact[]; timezone: string; onSubmit: (e: FormEvent) => void; onClose: () => void;
}) {
  const today = dateKeyInTimezone(new Date(), timezone);
  const [datePart, timePart] = form.date_echeance ? form.date_echeance.split('T') : ['', ''];
  const [showDesc, setShowDesc] = useState(Boolean(form.description));
  const [customDate, setCustomDate] = useState(false);
  const [query, setQuery] = useState('');
  const [listOpen, setListOpen] = useState(false);
  const title = useRef<HTMLInputElement>(null);
  const formEl = useRef<HTMLFormElement>(null);

  useEffect(() => { title.current?.focus(); }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) formEl.current?.requestSubmit(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const setDate = (date: string, time = timePart || '09:00') => setForm({ ...form, date_echeance: date ? `${date}T${time}` : '' });
  const chips: { label: string; date: string }[] = [
    { label: "Aujourd'hui", date: today }, { label: 'Demain', date: addDays(today, 1) }, { label: 'Lundi', date: nextMonday(today) }, { label: 'Dans 1 semaine', date: addDays(today, 7) },
  ];
  const selected = contacts.find(c => c.id === form.contact_id);
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return contacts.slice(0, 6);
    return contacts.filter(c => `${c.prenom} ${c.nom} ${c.entreprise}`.toLowerCase().includes(q)).slice(0, 6);
  }, [contacts, query]);

  return (
    <div className="fixed inset-0 z-[1200] flex items-end justify-center bg-black/30 p-0 sm:items-start sm:p-4 sm:pt-[12vh]" onClick={onClose}>
      <form ref={formEl} onSubmit={onSubmit} onClick={e => e.stopPropagation()} className="w-full max-w-lg rounded-t-2xl bg-white shadow-2xl ring-1 ring-slate-200 sm:rounded-xl">
        <div className="flex items-start gap-2 px-5 pt-4">
          <input ref={title} required value={form.titre} onChange={e => setForm({ ...form, titre: e.target.value })} placeholder="Que faut-il faire ?" aria-label="Titre de la tâche" className="min-w-0 flex-1 bg-transparent text-lg font-medium text-slate-900 placeholder:text-slate-300 focus:outline-none" />
          <button type="button" aria-label="Fermer" onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button>
        </div>

        <div className="space-y-4 px-5 pb-4 pt-3">
          {showDesc
            ? <textarea value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} rows={3} placeholder="Détails, contexte, liens…" className="w-full resize-none rounded-lg border border-slate-200 px-3 py-2 text-sm placeholder:text-slate-400 focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-200" />
            : <button type="button" onClick={() => setShowDesc(true)} className="inline-flex items-center gap-1 text-sm text-slate-400 hover:text-slate-700"><Plus className="h-3.5 w-3.5" />Ajouter une description</button>}

          <div>
            <p className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-500"><Calendar className="h-3.5 w-3.5" />Échéance</p>
            <div className="flex flex-wrap gap-1.5">
              {chips.map(c => <button key={c.label} type="button" onClick={() => { setCustomDate(false); setDate(c.date); }} className={`rounded-full border px-3 py-1 text-[13px] ${datePart === c.date && !customDate ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>{c.label}</button>)}
              <button type="button" onClick={() => setCustomDate(true)} className={`rounded-full border px-3 py-1 text-[13px] ${customDate || (datePart && !chips.some(c => c.date === datePart)) ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>Choisir…</button>
              {datePart && <button type="button" onClick={() => { setCustomDate(false); setDate(''); }} className="rounded-full px-2 py-1 text-[13px] text-slate-400 hover:text-slate-700">Sans date</button>}
            </div>
            {(customDate || (datePart && !chips.some(c => c.date === datePart))) && <input type="date" value={datePart} onChange={e => setDate(e.target.value)} className="mt-2 rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-200" />}
            {datePart && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <input type="time" value={timePart || '09:00'} onChange={e => setDate(datePart, e.target.value)} className="rounded-lg border border-slate-300 px-2.5 py-1 text-sm focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-200" />
                {TIMES.map(t => <button key={t} type="button" onClick={() => setDate(datePart, t)} className={`rounded-md px-2 py-1 text-xs ${timePart === t ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>{t}</button>)}
              </div>
            )}
          </div>

          <div className="relative">
            <p className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-500"><User className="h-3.5 w-3.5" />Contact lié <span className="font-normal text-slate-400">(facultatif)</span></p>
            {selected ? (
              <span className="inline-flex items-center gap-2 rounded-full bg-slate-100 py-1 pl-3 pr-1.5 text-sm text-slate-800">{selected.prenom} {selected.nom}{selected.entreprise ? <span className="text-slate-400">· {selected.entreprise}</span> : null}<button type="button" aria-label="Retirer le contact" onClick={() => setForm({ ...form, contact_id: '' })} className="rounded-full p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"><X className="h-3.5 w-3.5" /></button></span>
            ) : (
              <>
                <div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input value={query} onChange={e => { setQuery(e.target.value); setListOpen(true); }} onFocus={() => setListOpen(true)} placeholder="Rechercher un contact…" className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm placeholder:text-slate-400 focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-200" /></div>
                {listOpen && matches.length > 0 && <ul className="absolute z-10 mt-1 max-h-52 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg">{matches.map(c => <li key={c.id}><button type="button" onClick={() => { setForm({ ...form, contact_id: c.id }); setListOpen(false); setQuery(''); }} className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-slate-50"><span className="truncate text-slate-900">{c.prenom} {c.nom}</span><span className="truncate text-xs text-slate-400">{c.entreprise}</span></button></li>)}</ul>}
              </>
            )}
          </div>

          {editing && (
            <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-700">
              <span className={`flex h-4 w-4 items-center justify-center rounded border ${form.statut === 'Terminé' ? 'border-slate-900 bg-slate-900' : 'border-slate-300'}`}>{form.statut === 'Terminé' && <Check className="h-3 w-3 text-white" />}</span>
              <input type="checkbox" className="sr-only" checked={form.statut === 'Terminé'} onChange={e => setForm({ ...form, statut: e.target.checked ? 'Terminé' : 'En attente' })} />Tâche terminée
            </label>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3">
          <span className="hidden text-xs text-slate-400 sm:block">⌘ Entrée pour enregistrer</span>
          <div className="ml-auto flex gap-2"><button type="button" onClick={onClose} className="rounded-lg px-3.5 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100">Annuler</button><button type="submit" disabled={!form.titre.trim()} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-40">{editing ? 'Enregistrer' : 'Créer la tâche'}</button></div>
        </div>
      </form>
    </div>
  );
}
