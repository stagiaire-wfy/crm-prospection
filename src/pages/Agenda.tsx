import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { Contact, Interaction } from '../types/database';
import { Bell, CalendarDays, CalendarRange, CheckSquare, ChevronLeft, ChevronRight, LayoutGrid, List, MessageSquare, Rows3, Users } from 'lucide-react';
import PageHeader from '../ui/PageHeader';
import StatsChart from '../components/StatsChart';

type FilterPeriod = 'day' | 'week' | 'month';
type View = 'jour' | 'semaine' | 'mois' | 'liste';
type AgendaRelance = { id: string; contact_id: string; etape: number; date_relance: string; statut: string };
type Ev = { id: string; kind: 'tache' | 'relance' | 'echange'; title: string; sub: string; at: Date; allDay: boolean; done: boolean };
type AgendaTask = { id: string; titre: string; date_echeance: string | null; statut: string; contact_id: string | null };
const localKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

type Stats = {
  contactsAdded: number;
  interactionsByType: Record<string, number>;
  totalInteractions: number;
};

type DayData = {
  contacts: number;
  interactions: number;
};

const WEEKDAYS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const MONTHS_FR = [
  'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
  'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'
];

export default function Agenda() {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [interactions, setInteractions] = useState<Interaction[]>([]);
  const [taches, setTaches] = useState<AgendaTask[]>([]);
  const [relances, setRelances] = useState<AgendaRelance[]>([]);
  const [view, setView] = useState<View>('mois');
  const [filterPeriod, setFilterPeriod] = useState<FilterPeriod>('month');
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
  const [calendarYear, setCalendarYear] = useState(new Date().getFullYear());
  const [calendarMonth, setCalendarMonth] = useState(new Date().getMonth());
  const [stats, setStats] = useState<Stats>({
    contactsAdded: 0,
    interactionsByType: {},
    totalInteractions: 0,
  });

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    calculateStats();
  }, [contacts, interactions, filterPeriod, selectedDate]);

  useEffect(() => {
    const date = new Date(selectedDate);
    setCalendarMonth(date.getMonth());
    setCalendarYear(date.getFullYear());
  }, [selectedDate]);

  const loadData = async () => {
    const { data: contactsData } = await supabase
      .from('contacts')
      .select('*')
      .order('created_at', { ascending: false });

    const { data: interactionsData } = await supabase
      .from('interactions')
      .select('*')
      .order('date_heure', { ascending: false });

    const { data: tachesData } = await supabase.from('taches').select('id, titre, date_echeance, statut, contact_id').not('date_echeance', 'is', null);
    if (tachesData) setTaches(tachesData as AgendaTask[]);
    const { data: relancesData } = await supabase.from('relances').select('id, contact_id, etape, date_relance, statut');
    if (relancesData) setRelances(relancesData as AgendaRelance[]);
    if (contactsData) setContacts(contactsData);
    if (interactionsData) setInteractions(interactionsData);
  };

  const getDateRange = (date?: Date, period?: FilterPeriod) => {
    const d = date || new Date(selectedDate);
    const p = period || filterPeriod;
    let startDate: Date;
    let endDate: Date;

    if (p === 'day') {
      startDate = new Date(d);
      startDate.setHours(0, 0, 0, 0);
      endDate = new Date(d);
      endDate.setHours(23, 59, 59, 999);
    } else if (p === 'week') {
      const dayOfWeek = d.getDay();
      const diff = d.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1);
      startDate = new Date(d);
      startDate.setDate(diff);
      startDate.setHours(0, 0, 0, 0);
      endDate = new Date(startDate);
      endDate.setDate(startDate.getDate() + 6);
      endDate.setHours(23, 59, 59, 999);
    } else {
      startDate = new Date(d.getFullYear(), d.getMonth(), 1);
      startDate.setHours(0, 0, 0, 0);
      endDate = new Date(d.getFullYear(), d.getMonth() + 1, 0);
      endDate.setHours(23, 59, 59, 999);
    }

    return { startDate, endDate };
  };

  const calculateStats = () => {
    const { startDate, endDate } = getDateRange();

    const filteredContacts = contacts.filter((contact) => {
      const createdDate = new Date(contact.created_at);
      return createdDate >= startDate && createdDate <= endDate;
    });

    const filteredInteractions = interactions.filter((interaction) => {
      const interactionDate = new Date(interaction.date_heure);
      return interactionDate >= startDate && interactionDate <= endDate;
    });

    const interactionsByType: Record<string, number> = {};
    filteredInteractions.forEach((interaction) => {
      interactionsByType[interaction.type] = (interactionsByType[interaction.type] || 0) + 1;
    });

    setStats({
      contactsAdded: filteredContacts.length,
      interactionsByType,
      totalInteractions: filteredInteractions.length,
    });
  };

  const getDayData = (year: number, month: number, day: number): DayData => {
    const dayStart = new Date(year, month, day, 0, 0, 0, 0);
    const dayEnd = new Date(year, month, day, 23, 59, 59, 999);

    const dayContacts = contacts.filter((c) => {
      const d = new Date(c.created_at);
      return d >= dayStart && d <= dayEnd;
    }).length;

    const dayInteractions = interactions.filter((i) => {
      const d = new Date(i.date_heure);
      return d >= dayStart && d <= dayEnd;
    }).length;

    return { contacts: dayContacts, interactions: dayInteractions };
  };

  const getPeriodLabel = () => {
    const date = new Date(selectedDate);
    if (filterPeriod === 'day') {
      return date.toLocaleDateString('fr-FR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
    } else if (filterPeriod === 'week') {
      const { startDate, endDate } = getDateRange();
      return `Semaine du ${startDate.toLocaleDateString('fr-FR')} au ${endDate.toLocaleDateString('fr-FR')}`;
    } else {
      return date.toLocaleDateString('fr-FR', { year: 'numeric', month: 'long' });
    }
  };

  const getInteractionColor = (type: string) => {
    switch (type) {
      case 'Appel': return 'bg-blue-500';
      case 'WhatsApp': return 'bg-green-500';
      case 'SMS': return 'bg-orange-500';
      case 'Email': return 'bg-red-500';
      case 'Facebook': return 'bg-blue-700';
      case 'Instagram': return 'bg-pink-500';
      default: return 'bg-gray-500';
    }
  };

  const buildCalendarDays = () => {
    const firstDay = new Date(calendarYear, calendarMonth, 1).getDay();
    const startOffset = firstDay === 0 ? 6 : firstDay - 1;
    const daysInMonth = new Date(calendarYear, calendarMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(calendarYear, calendarMonth, 0).getDate();

    const days: { day: number; month: number; year: number; isCurrentMonth: boolean }[] = [];

    for (let i = startOffset - 1; i >= 0; i--) {
      const prevM = calendarMonth === 0 ? 11 : calendarMonth - 1;
      const prevY = calendarMonth === 0 ? calendarYear - 1 : calendarYear;
      days.push({ day: daysInPrevMonth - i, month: prevM, year: prevY, isCurrentMonth: false });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      days.push({ day: d, month: calendarMonth, year: calendarYear, isCurrentMonth: true });
    }

    const remaining = 42 - days.length;
    for (let d = 1; d <= remaining; d++) {
      const nextM = calendarMonth === 11 ? 0 : calendarMonth + 1;
      const nextY = calendarMonth === 11 ? calendarYear + 1 : calendarYear;
      days.push({ day: d, month: nextM, year: nextY, isCurrentMonth: false });
    }

    return days;
  };

  const calendarDays = buildCalendarDays();
  const todayStr = new Date().toISOString().split('T')[0];

  const handleDayClick = (year: number, month: number, day: number) => {
    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    setSelectedDate(dateStr);
    setFilterPeriod('day');
  };

  const ETAPE_LABEL = ['J+2', 'J+5', 'J+7', 'J+15', 'J+30'];
  const contactName = (id: string | null) => { const c = contacts.find(x => x.id === id); return c ? `${c.prenom} ${c.nom}` : 'Contact'; };
  const addDays = (key: string, n: number) => { const d = new Date(`${key}T12:00:00`); d.setDate(d.getDate() + n); return localKey(d); };
  const mondayOf = (key: string) => { const d = new Date(`${key}T12:00:00`); const w = d.getDay() === 0 ? 6 : d.getDay() - 1; d.setDate(d.getDate() - w); return localKey(d); };

  // Tous les événements (tâches, relances, échanges) sous une forme commune
  const events: Ev[] = [
    ...taches.filter(t => t.date_echeance).map(t => { const at = new Date(t.date_echeance as string); return { id: `t${t.id}`, kind: 'tache' as const, title: t.titre, sub: t.contact_id ? contactName(t.contact_id) : '', at, allDay: at.getHours() === 0 && at.getMinutes() === 0, done: t.statut === 'Terminé' }; }),
    ...relances.map(r => ({ id: `r${r.id}`, kind: 'relance' as const, title: `Relance ${ETAPE_LABEL[r.etape - 1] ?? ''}`.trim(), sub: contactName(r.contact_id), at: new Date(`${r.date_relance}T09:00:00`), allDay: true, done: r.statut !== 'en_attente' })),
    ...interactions.map(i => ({ id: `i${i.id}`, kind: 'echange' as const, title: contactName(i.contact_id), sub: `${i.type}${i.resultat ? ` · ${i.resultat}` : ''}`, at: new Date(i.date_heure), allDay: false, done: true })),
  ].sort((a, b) => a.at.getTime() - b.at.getTime());
  const eventsOn = (key: string) => events.filter(e => localKey(e.at) === key);
  const timeOf = (e: Ev) => e.allDay ? '' : e.at.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const KIND = {
    tache: { icon: CheckSquare, chip: 'bg-blue-50 text-blue-700', dot: 'bg-blue-500', label: 'Tâche' },
    relance: { icon: Bell, chip: 'bg-amber-50 text-amber-700', dot: 'bg-amber-500', label: 'Relance' },
    echange: { icon: MessageSquare, chip: 'bg-slate-100 text-slate-600', dot: 'bg-slate-400', label: 'Échange' },
  } as const;

  const shift = (dir: -1 | 1) => {
    if (view === 'jour') setSelectedDate(addDays(selectedDate, dir));
    else if (view === 'semaine') setSelectedDate(addDays(selectedDate, 7 * dir));
    else if (view === 'liste') setSelectedDate(addDays(selectedDate, 30 * dir));
    else { const d = new Date(`${selectedDate}T12:00:00`); d.setDate(1); d.setMonth(d.getMonth() + dir); setSelectedDate(localKey(d)); }
  };
  const goToday = () => setSelectedDate(localKey(new Date()));
  const changeView = (v: View) => { setView(v); setFilterPeriod(v === 'jour' ? 'day' : v === 'semaine' ? 'week' : 'month'); };
  const openDay = (key: string) => { setSelectedDate(key); changeView('jour'); };

  const weekStart = mondayOf(selectedDate);
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const label = view === 'jour'
    ? new Date(`${selectedDate}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    : view === 'semaine'
      ? `${new Date(`${weekDays[0]}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} – ${new Date(`${weekDays[6]}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}`
      : view === 'liste'
        ? `À partir du ${new Date(`${selectedDate}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`
        : `${MONTHS_FR[calendarMonth]} ${calendarYear}`;
  const dayNameShort = (key: string) => new Date(`${key}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'short' });
  const dayNum = (key: string) => Number(key.slice(8));

  const chip = (e: Ev, compact = false) => {
    const k = KIND[e.kind]; const Icon = k.icon;
    return (
      <div key={e.id} className={`flex items-start gap-2 rounded-lg border border-slate-200 bg-white ${compact ? 'px-2 py-1.5' : 'px-3 py-2'} ${e.done && e.kind !== 'echange' ? 'opacity-50' : ''}`}>
        <span className={`mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded ${k.chip}`}><Icon className="h-3 w-3" /></span>
        <span className="min-w-0 flex-1"><span className={`block truncate ${compact ? 'text-xs' : 'text-sm'} font-medium text-slate-900 ${e.done && e.kind !== 'echange' ? 'line-through' : ''}`}>{e.title}</span>{e.sub && <span className="block truncate text-xs text-slate-400">{e.sub}</span>}</span>
        {timeOf(e) && <span className="flex-shrink-0 text-xs tabular-nums text-slate-400">{timeOf(e)}</span>}
      </div>
    );
  };

  const views: { id: View; label: string; icon: typeof CalendarDays }[] = [
    { id: 'jour', label: 'Jour', icon: CalendarDays }, { id: 'semaine', label: 'Semaine', icon: Rows3 },
    { id: 'mois', label: 'Mois', icon: LayoutGrid }, { id: 'liste', label: 'Liste', icon: List },
  ];
  const dayEvents = eventsOn(selectedDate);
  const HOURS = Array.from({ length: 15 }, (_, i) => i + 7);
  const upcoming = Array.from({ length: 30 }, (_, i) => addDays(selectedDate, i)).map(k => [k, eventsOn(k)] as const).filter(([, list]) => list.length);

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <PageHeader title="Agenda" subtitle="Tâches, relances et échanges au même endroit." />

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-2">
          <button onClick={goToday} className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">Aujourd'hui</button>
          <div className="flex"><button onClick={() => shift(-1)} aria-label="Précédent" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><ChevronLeft className="h-4 w-4" /></button><button onClick={() => shift(1)} aria-label="Suivant" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><ChevronRight className="h-4 w-4" /></button></div>
          <h2 className="text-base font-semibold capitalize text-slate-900">{label}</h2>
        </div>
        <div className="inline-flex self-start rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-sm">
          {views.map(v => <button key={v.id} onClick={() => changeView(v.id)} className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 font-medium transition-colors ${view === v.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900'}`}><v.icon className="h-3.5 w-3.5" />{v.label}</button>)}
        </div>
      </div>

      {view === 'mois' && (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
          <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="mb-1 grid grid-cols-7">{WEEKDAYS.map(d => <div key={d} className="py-2 text-center text-xs font-medium text-slate-400">{d}</div>)}</div>
            <div className="grid grid-cols-7 gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-200">
              {calendarDays.map((cell, idx) => {
                const dateStr = `${cell.year}-${String(cell.month + 1).padStart(2, '0')}-${String(cell.day).padStart(2, '0')}`;
                const list = cell.isCurrentMonth ? eventsOn(dateStr) : [];
                const count = (k: Ev['kind']) => list.filter(e => e.kind === k && !(e.done && k !== 'echange')).length;
                const data = cell.isCurrentMonth ? getDayData(cell.year, cell.month, cell.day) : null;
                const isToday = dateStr === todayStr; const isSelected = dateStr === selectedDate;
                return (
                  <button key={idx} onClick={() => handleDayClick(cell.year, cell.month, cell.day)} onDoubleClick={() => openDay(dateStr)} className={`relative flex min-h-[56px] flex-col items-start p-1.5 text-left transition-colors sm:min-h-[88px] ${cell.isCurrentMonth ? 'bg-white hover:bg-slate-50' : 'bg-slate-50 text-slate-300'} ${isSelected ? '!bg-slate-50 ring-2 ring-inset ring-slate-900' : ''}`}>
                    <span className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-medium ${isToday ? 'bg-slate-900 text-white' : cell.isCurrentMonth ? 'text-slate-700' : ''}`}>{cell.day}</span>
                    <span className="mt-auto hidden w-full space-y-0.5 sm:block">
                      {count('tache') > 0 && <span className="flex items-center gap-1 rounded bg-blue-50 px-1 py-0.5 text-[11px] font-medium text-blue-700"><CheckSquare className="h-2.5 w-2.5" />{count('tache')}</span>}
                      {count('relance') > 0 && <span className="flex items-center gap-1 rounded bg-amber-50 px-1 py-0.5 text-[11px] font-medium text-amber-700"><Bell className="h-2.5 w-2.5" />{count('relance')}</span>}
                      {count('echange') > 0 && <span className="flex items-center gap-1 rounded bg-slate-100 px-1 py-0.5 text-[11px] font-medium text-slate-600"><MessageSquare className="h-2.5 w-2.5" />{count('echange')}</span>}
                      {data && data.contacts > 0 && <span className="flex items-center gap-1 rounded bg-violet-50 px-1 py-0.5 text-[11px] font-medium text-violet-700"><Users className="h-2.5 w-2.5" />{data.contacts}</span>}
                    </span>
                    {list.length > 0 && <span className="absolute right-1.5 top-2 h-1.5 w-1.5 rounded-full bg-blue-500 sm:hidden" />}
                  </button>
                );
              })}
            </div>
            <p className="mt-3 text-xs text-slate-400">Cliquez sur un jour pour le détailler, double-cliquez pour ouvrir la vue Jour.</p>
          </section>
          <section className="rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4"><div><p className="text-xs text-slate-400">Journée</p><h3 className="text-base font-semibold capitalize text-slate-900">{new Date(`${selectedDate}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}</h3></div><button onClick={() => openDay(selectedDate)} className="text-xs font-medium text-slate-500 hover:text-slate-900">Ouvrir</button></div>
            <div className="max-h-[520px] space-y-2 overflow-y-auto p-5">{dayEvents.length === 0 ? <p className="py-8 text-center text-sm text-slate-400">Rien de prévu ce jour.</p> : dayEvents.map(e => chip(e))}</div>
          </section>
        </div>
      )}

      {view === 'semaine' && (
        <div className="grid gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 md:grid-cols-7">
          {weekDays.map(k => {
            const list = eventsOn(k); const isToday = k === localKey(new Date());
            return (
              <div key={k} className="flex min-h-[220px] flex-col bg-white">
                <button onClick={() => openDay(k)} className="flex items-center gap-2 border-b border-slate-100 px-3 py-2.5 text-left hover:bg-slate-50"><span className="text-xs capitalize text-slate-400">{dayNameShort(k)}</span><span className={`flex h-6 w-6 items-center justify-center rounded-full text-sm font-medium ${isToday ? 'bg-slate-900 text-white' : 'text-slate-800'}`}>{dayNum(k)}</span>{list.length > 0 && <span className="ml-auto text-xs text-slate-400">{list.length}</span>}</button>
                <div className="flex-1 space-y-1.5 p-2">{list.length === 0 ? <p className="px-1 pt-2 text-xs text-slate-300">—</p> : list.map(e => chip(e, true))}</div>
              </div>
            );
          })}
        </div>
      )}

      {view === 'jour' && (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          {dayEvents.some(e => e.allDay) && (
            <div className="grid grid-cols-[64px_minmax(0,1fr)] border-b border-slate-200 bg-slate-50"><span className="px-3 py-3 text-xs text-slate-400">Journée</span><div className="space-y-1.5 p-2">{dayEvents.filter(e => e.allDay).map(e => chip(e))}</div></div>
          )}
          <div className="divide-y divide-slate-100">
            {HOURS.map(h => {
              const list = dayEvents.filter(e => !e.allDay && e.at.getHours() === h);
              return (
                <div key={h} className="grid min-h-[48px] grid-cols-[64px_minmax(0,1fr)]">
                  <span className="px-3 py-3 text-xs tabular-nums text-slate-400">{String(h).padStart(2, '0')}:00</span>
                  <div className="space-y-1.5 border-l border-slate-100 p-2">{list.map(e => chip(e))}</div>
                </div>
              );
            })}
          </div>
          {dayEvents.length === 0 && <p className="border-t border-slate-100 py-10 text-center text-sm text-slate-400">Rien de prévu ce jour.</p>}
        </section>
      )}

      {view === 'liste' && (
        <div className="space-y-5">
          {upcoming.length === 0 && <div className="rounded-xl border border-slate-200 bg-white py-16 text-center text-sm text-slate-400">Rien de prévu dans les 30 prochains jours.</div>}
          {upcoming.map(([k, list]) => (
            <section key={k}>
              <h3 className="mb-2 flex items-center gap-2 px-1 text-xs font-medium capitalize text-slate-500"><CalendarRange className="h-3.5 w-3.5" />{new Date(`${k}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}{k === localKey(new Date()) && <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-medium text-white">Aujourd'hui</span>}</h3>
              <div className="space-y-1.5">{list.map(e => chip(e))}</div>
            </section>
          ))}
        </div>
      )}

      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4"><h2 className="text-sm font-semibold text-slate-900">Statistiques</h2><p className="text-xs capitalize text-slate-400">{getPeriodLabel()}</p></div>
        <div className="grid gap-px bg-slate-200 sm:grid-cols-2 lg:grid-cols-4">
          <div className="bg-white p-5"><p className="text-xs text-slate-500">Nouveaux contacts</p><p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{stats.contactsAdded}</p></div>
          <div className="bg-white p-5"><p className="text-xs text-slate-500">Échanges</p><p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{stats.totalInteractions}</p></div>
          <div className="bg-white p-5 sm:col-span-2">
            <p className="mb-2 text-xs text-slate-500">Par canal</p>
            {Object.keys(stats.interactionsByType).length === 0 ? <p className="text-sm text-slate-400">Aucun échange sur la période.</p> : (
              <div className="flex flex-wrap gap-x-5 gap-y-2">{Object.entries(stats.interactionsByType).map(([type, count]) => <span key={type} className="inline-flex items-center gap-2 text-sm text-slate-700"><span className={`h-2 w-2 rounded-full ${getInteractionColor(type)}`} />{type}<strong className="font-semibold text-slate-900">{count}</strong></span>)}</div>
            )}
          </div>
        </div>
        <div className="border-t border-slate-200 p-4 sm:p-5"><StatsChart interactions={interactions} selectedDate={selectedDate} filterPeriod={filterPeriod} /></div>
      </section>
    </div>
  );
}
