import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Download, ExternalLink, FileJson, Plus, Table2, Trash2, Workflow } from 'lucide-react';
import { supabase } from '../lib/supabase';
import PageHeader from '../ui/PageHeader';
import InfoTip from '../ui/InfoTip';
import { Panel, Empty, btn, btnGhost, Field, TextInput, Select, Pill } from './kit';

type Wf = { id: string; code: string; nom: string; description: string | null; categorie: string; declenchement: string; n8n_workflow_id: string | null; url: string | null; actif: boolean; workflow_json: Record<string, unknown> | null; client_id: string | null };
type Sheet = { id: string; titre: string; url: string; client_id: string | null };
type Client = { id: string; prenom: string | null; nom: string | null; entreprise: string | null };

const N8N_BASE = 'https://alyah-knowledge.app.n8n.cloud/workflow/';
const TRIGGER = { manuel: 'Manuel', planifie: 'Planifié', webhook: 'Déclenché par le CRM' } as const;

// Analyse d'un export n8n : nom, déclencheur, secrets en clair.
function inspectWorkflow(json: any, fileName: string) { // eslint-disable-line @typescript-eslint/no-explicit-any
  if (!json || !Array.isArray(json.nodes) || typeof json.connections !== 'object') throw new Error('Ce fichier n\'est pas un export de workflow n8n (nodes / connections introuvables).');
  const trig = json.nodes.find((n: any) => /trigger|webhook/i.test(String(n.type))); // eslint-disable-line @typescript-eslint/no-explicit-any
  const declenchement = !trig ? 'manuel' : /schedule|cron/i.test(trig.type) ? 'planifie' : /webhook/i.test(trig.type) ? 'webhook' : 'manuel';
  const secrets: string[] = [];
  const walk = (v: unknown, node: string, key = '') => { if (typeof v === 'string') { if (/secret|api[-_ ]?key|token|password|authorization/i.test(key) && v.length > 12 && !v.startsWith('=')) secrets.push(`${node} (${key})`); } else if (v && typeof v === 'object') { const o = v as Record<string, unknown>; if (typeof o.name === 'string' && typeof o.value === 'string' && /secret|api[-_ ]?key|token|authorization/i.test(o.name) && o.value.length > 12 && !o.value.startsWith('=')) secrets.push(`${node} (${o.name})`); for (const [k, x] of Object.entries(o)) walk(x, node, k); } };
  for (const n of json.nodes) walk(n.parameters, String(n.name));
  return { nom: String(json.name || fileName.replace(/\.json$/i, '')), declenchement, nodes: json.nodes.length, secrets: [...new Set(secrets)] };
}

const httpsUrl = (value: string) => { try { const u = new URL(value.trim()); return u.protocol === 'https:' ? u.toString() : ''; } catch { return ''; } };
const clientName = (c: Client) => c.entreprise?.trim() || [c.prenom, c.nom].filter(Boolean).join(' ') || 'Client sans nom';
const iconButton = 'rounded-lg p-2 text-slate-300 hover:bg-red-50 hover:text-red-600';

function ClientSelect({ value, clients, onChange, label }: { value: string | null; clients: Client[]; onChange: (id: string | null) => void; label: string }) {
  return (
    <Select value={value ?? ''} onChange={e => onChange(e.target.value || null)} aria-label={label} className={`!w-56 !py-1.5 ${value ? 'font-medium text-slate-900' : 'text-slate-400'}`}>
      <option value="">Aucun client</option>
      {clients.map(c => <option key={c.id} value={c.id}>{clientName(c)}</option>)}
    </Select>
  );
}

export default function Automatisation() {
  const [tab, setTab] = useState<'workflows' | 'sheets'>('workflows');
  const [wfs, setWfs] = useState<Wf[]>([]);
  const [sheets, setSheets] = useState<Sheet[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [filter, setFilter] = useState('');
  const [error, setError] = useState('');
  const [upload, setUpload] = useState<{ nom: string; declenchement: string; nodes: number; secrets: string[]; json: Record<string, unknown> } | null>(null);
  const [wfForm, setWfForm] = useState({ nom: '', url: '', client_id: null as string | null });
  const [sheetForm, setSheetForm] = useState({ titre: '', url: '', client_id: null as string | null });

  const load = useCallback(async () => {
    const [a, b, c] = await Promise.all([
      supabase.from('automation_workflows').select('*').order('nom'),
      supabase.from('automation_sheets').select('id, titre, url, client_id').order('created_at', { ascending: false }),
      supabase.from('clients').select('id, prenom, nom, entreprise').order('entreprise'),
    ]);
    const failed = a.error ?? b.error ?? c.error;
    setError(failed ? (/automation_sheets/.test(failed.message) ? 'La base de données n\'est pas à jour : la migration « automatisation » doit être appliquée.' : failed.message) : '');
    // Le workflow de génération de blog n'est plus proposé.
    setWfs(((a.data ?? []) as Wf[]).filter(w => w.categorie !== 'blog'));
    setSheets((b.data ?? []) as Sheet[]);
    setClients((c.data ?? []) as Client[]);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const check = async (request: PromiseLike<{ error: { message: string } | null }>) => {
    const { error: e } = await request;
    await load();
    if (e) setError(e.message);
    return !e;
  };
  const assign = (table: 'automation_workflows' | 'automation_sheets', id: string, client_id: string | null) => {
    if (table === 'automation_workflows') setWfs(list => list.map(w => (w.id === id ? { ...w, client_id } : w)));
    else setSheets(list => list.map(s => (s.id === id ? { ...s, client_id } : s)));
    void check(supabase.from(table).update({ client_id }).eq('id', id));
  };
  const remove = (table: 'automation_workflows' | 'automation_sheets', id: string, question: string) => {
    if (confirm(question)) void check(supabase.from(table).delete().eq('id', id));
  };

  const addWorkflow = async () => {
    const url = httpsUrl(wfForm.url);
    if (!wfForm.nom.trim() || !url) { setError('Indiquez un nom et un lien commençant par https://'); return; }
    if (await check(supabase.from('automation_workflows').insert({ code: `lien-${Date.now()}`, nom: wfForm.nom.trim(), url, categorie: 'autre', client_id: wfForm.client_id }))) setWfForm({ nom: '', url: '', client_id: null });
  };
  const addSheet = async () => {
    const url = httpsUrl(sheetForm.url);
    if (!sheetForm.titre.trim() || !url) { setError('Indiquez un titre et un lien commençant par https://'); return; }
    if (await check(supabase.from('automation_sheets').insert({ titre: sheetForm.titre.trim(), url, client_id: sheetForm.client_id }))) setSheetForm({ titre: '', url: '', client_id: null });
  };
  const onJsonFile = async (file: File) => {
    setError('');
    try { const json = JSON.parse(await file.text()); setUpload({ ...inspectWorkflow(json, file.name), json }); }
    catch (e) { setUpload(null); setError((e as Error).message.includes('JSON') ? 'Fichier JSON invalide.' : (e as Error).message); }
  };
  const saveUpload = async () => {
    if (!upload) return;
    if (await check(supabase.from('automation_workflows').insert({ code: `import-${Date.now()}`, nom: upload.nom, description: `Importé depuis un fichier · ${upload.nodes} nœuds`, categorie: 'autre', declenchement: upload.declenchement, workflow_json: upload.json, actif: false }))) setUpload(null);
  };
  const downloadWf = (w: Wf) => { const url = URL.createObjectURL(new Blob([JSON.stringify(w.workflow_json, null, 2)], { type: 'application/json' })); const a = document.createElement('a'); a.href = url; a.download = `${w.nom.replace(/[^\w-]+/g, '-')}.json`; a.click(); URL.revokeObjectURL(url); };

  const matches = (client_id: string | null) => !filter || (filter === 'none' ? !client_id : client_id === filter);
  const visibleWfs = wfs.filter(w => matches(w.client_id));
  const visibleSheets = sheets.filter(s => matches(s.client_id));
  const linkOf = (w: Wf) => w.url || (w.n8n_workflow_id ? `${N8N_BASE}${w.n8n_workflow_id}` : '');

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title={<span className="inline-flex items-center gap-2">Automatisation<InfoTip text="Vos automatisations tournent dans n8n et vos tableaux dans Google Sheets. Ici vous les retrouvez, vous les ouvrez en un clic et vous les reliez à un client." /></span>}
        subtitle="Workflows n8n et fichiers Google Sheets, reliés à vos clients."
      />
      {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-sm">
          {([['workflows', 'Workflows n8n', Workflow], ['sheets', 'Google Sheets', Table2]] as const).map(([id, label, Icon]) => <button key={id} onClick={() => setTab(id)} className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 font-medium ${tab === id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900'}`}><Icon className="h-3.5 w-3.5" />{label}</button>)}
        </div>
        <Select value={filter} onChange={e => setFilter(e.target.value)} aria-label="Filtrer par client" className="!w-56">
          <option value="">Tous les clients</option><option value="none">Sans client</option>
          {clients.map(c => <option key={c.id} value={c.id}>{clientName(c)}</option>)}
        </Select>
      </div>

      {tab === 'workflows' && (
        <div className="space-y-4">
          <form onSubmit={e => { e.preventDefault(); void addWorkflow(); }} className="grid items-end gap-3 rounded-xl border border-slate-200 bg-white p-4 lg:grid-cols-[1fr_1.4fr_auto_auto_auto]">
            <Field label="Nom du workflow"><TextInput value={wfForm.nom} onChange={e => setWfForm({ ...wfForm, nom: e.target.value })} placeholder="Relance des leads" /></Field>
            <Field label="Lien n8n"><TextInput value={wfForm.url} onChange={e => setWfForm({ ...wfForm, url: e.target.value })} placeholder={`${N8N_BASE}…`} /></Field>
            <Field label="Client"><ClientSelect label="Client du nouveau workflow" value={wfForm.client_id} clients={clients} onChange={client_id => setWfForm({ ...wfForm, client_id })} /></Field>
            <button type="submit" className={btn}><Plus className="h-4 w-4" />Ajouter</button>
            <label title="Importer un fichier JSON exporté de n8n" className={`${btnGhost} cursor-pointer`}><FileJson className="h-4 w-4" />Importer un JSON<input type="file" accept=".json,application/json" className="sr-only" onChange={e => { const f = e.target.files?.[0]; if (f) void onJsonFile(f); e.target.value = ''; }} /></label>
          </form>
          {upload && (
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-start justify-between gap-4"><div><p className="text-sm font-semibold text-slate-900">{upload.nom}</p><p className="mt-0.5 text-xs text-slate-500">{upload.nodes} nœuds · {TRIGGER[upload.declenchement as keyof typeof TRIGGER]}</p></div>
                <div className="flex gap-2"><button className={btnGhost} onClick={() => setUpload(null)}>Annuler</button><button className={btn} onClick={() => void saveUpload()}>Enregistrer dans le CRM</button></div></div>
              {upload.secrets.length > 0 && <div className="mt-3 flex gap-2 rounded-lg bg-amber-50 px-3 py-2.5 text-sm text-amber-800"><AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" /><div><p className="font-medium">Ce fichier contient des secrets en clair</p><p className="text-xs">{upload.secrets.join(' · ')}. Remplacez-les par des credentials n8n avant de l'enregistrer ou de le partager.</p></div></div>}
            </div>
          )}
          <Panel>
            {visibleWfs.length === 0 ? <Empty>Aucun workflow ici.</Empty> : (
              <ul className="divide-y divide-slate-100">
                {visibleWfs.map(w => (
                  <li key={w.id} className="flex flex-wrap items-center gap-3 px-5 py-4">
                    <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-orange-50 text-orange-600"><Workflow className="h-4 w-4" /></span>
                    <span className="min-w-[12rem] flex-1"><span className="block text-sm font-medium text-slate-900">{w.nom}</span>{w.description && <span className="block text-xs text-slate-500">{w.description}</span>}<span className="mt-1 block text-xs text-slate-400">{TRIGGER[w.declenchement as keyof typeof TRIGGER] ?? w.declenchement}</span></span>
                    {w.actif && <Pill tone="green">Actif</Pill>}
                    <ClientSelect label={`Client de ${w.nom}`} value={w.client_id} clients={clients} onChange={id => assign('automation_workflows', w.id, id)} />
                    {linkOf(w) && <a href={linkOf(w)} target="_blank" rel="noopener noreferrer" className={btnGhost}>Ouvrir dans n8n<ExternalLink className="h-3.5 w-3.5" /></a>}
                    {w.workflow_json && <button onClick={() => downloadWf(w)} title="Télécharger le JSON" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-900"><Download className="h-4 w-4" /></button>}
                    <button onClick={() => remove('automation_workflows', w.id, 'Retirer ce workflow du CRM ? Il n\'est pas supprimé dans n8n.')} aria-label={`Retirer ${w.nom}`} className={iconButton}><Trash2 className="h-4 w-4" /></button>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      )}

      {tab === 'sheets' && (
        <div className="space-y-4">
          <form onSubmit={e => { e.preventDefault(); void addSheet(); }} className="grid items-end gap-3 rounded-xl border border-slate-200 bg-white p-4 lg:grid-cols-[1fr_1.6fr_auto_auto]">
            <Field label="Titre du fichier"><TextInput value={sheetForm.titre} onChange={e => setSheetForm({ ...sheetForm, titre: e.target.value })} placeholder="Suivi SEO — Cabinet Martin" /></Field>
            <Field label="Lien Google Sheets"><TextInput value={sheetForm.url} onChange={e => setSheetForm({ ...sheetForm, url: e.target.value })} placeholder="https://docs.google.com/spreadsheets/d/…" /></Field>
            <Field label="Client"><ClientSelect label="Client du nouveau fichier" value={sheetForm.client_id} clients={clients} onChange={client_id => setSheetForm({ ...sheetForm, client_id })} /></Field>
            <button type="submit" className={btn}><Plus className="h-4 w-4" />Ajouter</button>
          </form>
          <Panel>
            {visibleSheets.length === 0 ? <Empty>Aucun fichier ici. Ajoutez un titre et un lien Google Sheets.</Empty> : (
              <ul className="divide-y divide-slate-100">
                {visibleSheets.map(s => (
                  <li key={s.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                    <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600"><Table2 className="h-4 w-4" /></span>
                    <a href={s.url} target="_blank" rel="noopener noreferrer" className="min-w-[12rem] flex-1 text-sm font-medium text-slate-900 hover:underline">{s.titre}</a>
                    <ClientSelect label={`Client de ${s.titre}`} value={s.client_id} clients={clients} onChange={id => assign('automation_sheets', s.id, id)} />
                    <a href={s.url} target="_blank" rel="noopener noreferrer" className={btnGhost}>Ouvrir<ExternalLink className="h-3.5 w-3.5" /></a>
                    <button onClick={() => remove('automation_sheets', s.id, 'Retirer ce fichier du CRM ? Il n\'est pas supprimé dans Google.')} aria-label={`Retirer ${s.titre}`} className={iconButton}><Trash2 className="h-4 w-4" /></button>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      )}
    </div>
  );
}
