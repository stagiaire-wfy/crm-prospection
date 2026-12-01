import { useEffect, useState } from 'react';
import { Paperclip, Search, SlidersHorizontal, Star, X } from 'lucide-react';
import { Filters, NO_FILTERS } from './api';
import { inputClass } from './ui';

const PERIODS: [Filters['period'], string][] = [['any', 'Toutes les dates'], ['today', "Aujourd'hui"], ['7d', '7 derniers jours'], ['30d', '30 derniers jours'], ['month', 'Ce mois-ci'], ['custom', 'Du… au…']];

export default function FilterBar({ value, onChange }: { value: Filters; onChange: (filters: Filters) => void }) {
  const [draft, setDraft] = useState(value);
  const [advanced, setAdvanced] = useState(false);
  useEffect(() => setDraft(value), [value]);

  // Les pastilles et les dates s'appliquent aussitôt ; les champs de texte à la validation.
  const apply = (patch: Partial<Filters>) => { const next = { ...draft, ...patch }; setDraft(next); onChange(next); };
  const active = JSON.stringify(value) !== JSON.stringify(NO_FILTERS);
  const chip = (on: boolean) => `inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${on ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 text-slate-600 hover:bg-slate-100'}`;
  const field = (key: 'from' | 'to' | 'subject', label: string) => (
    <label className="text-xs text-slate-500">{label}<input value={draft[key]} onChange={e => setDraft({ ...draft, [key]: e.target.value })} className={`${inputClass} mt-1`} /></label>
  );

  return (
    <form onSubmit={e => { e.preventDefault(); onChange(draft); setAdvanced(false); }} className="space-y-2 border-b border-slate-200 p-2.5">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input value={draft.text} onChange={e => setDraft({ ...draft, text: e.target.value })} placeholder="Rechercher dans les mails" aria-label="Rechercher dans les mails"
          className="w-full rounded-full border border-transparent bg-slate-100 py-2 pl-10 pr-10 text-sm focus:border-slate-300 focus:bg-white focus:outline-none" />
        <button type="button" onClick={() => setAdvanced(a => !a)} title="Filtres avancés" aria-label="Filtres avancés" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-slate-500 hover:bg-slate-200"><SlidersHorizontal className="h-4 w-4" /></button>
      </div>
      {advanced && (
        <div className="grid gap-2 rounded-xl border border-slate-200 p-3 sm:grid-cols-3">
          {field('from', 'Expéditeur')}{field('to', 'Destinataire')}{field('subject', 'Objet')}
          <label className="flex items-center gap-2 text-xs text-slate-600 sm:col-span-2"><input type="checkbox" checked={draft.everywhere} onChange={e => setDraft({ ...draft, everywhere: e.target.checked })} />Chercher dans tous les dossiers</label>
          <button type="submit" className="justify-self-end rounded-lg bg-slate-900 px-3.5 py-1.5 text-sm font-medium text-white">Rechercher</button>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-1.5">
        <select value={draft.period} onChange={e => apply({ period: e.target.value as Filters['period'] })} aria-label="Période" className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600">
          {PERIODS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
        {draft.period === 'custom' && <>
          <input type="date" value={draft.after} max={draft.before || undefined} onChange={e => apply({ after: e.target.value })} aria-label="Depuis le" className="rounded-full border border-slate-200 px-2.5 py-0.5 text-xs text-slate-600" />
          <span className="text-xs text-slate-400">au</span>
          <input type="date" value={draft.before} min={draft.after || undefined} onChange={e => apply({ before: e.target.value })} aria-label="Jusqu'au" className="rounded-full border border-slate-200 px-2.5 py-0.5 text-xs text-slate-600" />
        </>}
        <button type="button" onClick={() => apply({ unread: !draft.unread })} aria-pressed={draft.unread} className={chip(draft.unread)}>Non lus</button>
        <button type="button" onClick={() => apply({ attachment: !draft.attachment })} aria-pressed={draft.attachment} className={chip(draft.attachment)}><Paperclip className="h-3 w-3" />Pièce jointe</button>
        <button type="button" onClick={() => apply({ starred: !draft.starred })} aria-pressed={draft.starred} className={chip(draft.starred)}><Star className="h-3 w-3" />Suivis</button>
        {active && <button type="button" onClick={() => { setDraft(NO_FILTERS); onChange(NO_FILTERS); setAdvanced(false); }} className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-500 hover:text-slate-900"><X className="h-3 w-3" />Effacer</button>}
      </div>
    </form>
  );
}
