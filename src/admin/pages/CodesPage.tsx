// @ts-nocheck -- code importé de Crm-wfy, typage à nettoyer progressivement
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, Copy, ExternalLink, Eye, EyeOff, KeyRound, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import PageHeader from '../../ui/PageHeader';
import InfoTip from '../../ui/InfoTip';
import { ServiceLogo, ServicePicker } from '../../components/ServiceLogo';
import { detectService } from '../../lib/services';
import { formatPrenom, formatNom } from '../utils/format';

type Cred = { id: string; client_id: string; nom: string; type: string; valeur: string; identifiant: string | null; url: string | null; notes: string | null };
type ClientRow = { id: string; prenom: string; nom: string; entreprise: string | null };

const TYPES: Record<string, string> = {
  hebergement: 'Hébergement', domaine: 'Nom de domaine', cms: 'Site / CMS (WordPress…)', email: 'Boîte email', ftp: 'FTP / SSH', google: 'Google (Analytics, Search Console…)',
  reseau_social: 'Réseau social', outil: 'Outil tiers', api: 'Clé API', supabase_url: 'Supabase URL', supabase_anon_key: 'Supabase Anon Key', supabase_service_role: 'Supabase Service Role',
  github_token: 'GitHub Token', netlify_token: 'Netlify Token', gsc_client_id: 'Google Client ID', gsc_client_secret: 'Google Client Secret', gsc_redirect_uri: 'Google Redirect URI', autre: 'Autre',
};
const FORM_TYPES = ['hebergement', 'domaine', 'cms', 'email', 'ftp', 'google', 'reseau_social', 'outil', 'api', 'autre'];
const empty = { id: '', client_id: '', nom: '', type: 'hebergement', identifiant: '', valeur: '', url: '', notes: '' };
const fieldCls = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm placeholder:text-slate-400 focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-200';

const serviceOf = (r: { nom: string; url: string | null; type: string }) => detectService(r.nom, r.url, TYPES[r.type]);

export const CodesPage: React.FC = () => {
  const [rows, setRows] = useState<Cred[]>([]);
  const [clients, setClients] = useState<ClientRow[]>([]);
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [clientFilter, setClientFilter] = useState('');
  const [shown, setShown] = useState<Set<string>>(new Set());
  const [copied, setCopied] = useState('');
  const [opened, setOpened] = useState<Set<string>>(new Set());
  const [form, setForm] = useState<typeof empty | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const [a, b] = await Promise.all([supabase.from('client_credentials').select('*').order('nom'), supabase.from('clients').select('id, prenom, nom, entreprise').order('nom')]);
    if (a.error || b.error) setError((a.error ?? b.error).message); else { setError(''); setRows(a.data ?? []); setClients(b.data ?? []); }
    setLoading(false);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const clientName = (id: string) => { const c = clients.find(x => x.id === id); return c ? `${formatPrenom(c.prenom)} ${formatNom(c.nom)}` : 'Client supprimé'; };
  const clientCompany = (id: string) => clients.find(x => x.id === id)?.entreprise ?? '';
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(r => (!type || r.type === type) && (!clientFilter || r.client_id === clientFilter) && (!q || [r.nom, r.identifiant, r.url, r.notes, clientName(r.client_id), clientCompany(r.client_id)].some(v => (v ?? '').toLowerCase().includes(q))));
  }, [rows, search, type, clientFilter, clients]); // eslint-disable-line react-hooks/exhaustive-deps
  const groups = useMemo(() => { const m = new Map<string, Cred[]>(); visible.forEach(r => m.set(r.client_id, [...(m.get(r.client_id) ?? []), r])); return [...m.entries()].sort((a, b) => clientName(a[0]).localeCompare(clientName(b[0]), 'fr')); }, [visible, clients]); // eslint-disable-line react-hooks/exhaustive-deps
  const usedTypes = [...new Set(rows.map(r => r.type))];

  const copy = async (value: string, key: string) => { await navigator.clipboard.writeText(value); setCopied(key); setTimeout(() => setCopied(''), 1600); };
  const toggle = (id: string) => setShown(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  // Refermer une fiche remasque ses mots de passe.
  const toggleClient = (cid: string, list: Cred[]) => {
    if (opened.has(cid)) setShown(s => { const n = new Set(s); list.forEach(r => n.delete(r.id)); return n; });
    setOpened(s => { const n = new Set(s); if (n.has(cid)) n.delete(cid); else n.add(cid); return n; });
  };
  // Choisir un logo remplit le libellé et le type ; ce qui a été tapé à la main est conservé.
  const pickService = (s) => setForm(f => f && ({ ...f, nom: !f.nom.trim() || detectService(f.nom)?.name === f.nom ? s.name : f.nom.includes(s.name) ? f.nom : `${s.name} · ${f.nom}`, type: s.type }));
  const save = async () => {
    if (!form || !form.client_id || !form.nom.trim() || !form.valeur.trim()) return;
    const payload = { client_id: form.client_id, nom: form.nom.trim(), type: form.type, identifiant: form.identifiant.trim() || null, valeur: form.valeur.trim(), url: form.url.trim() || null, notes: form.notes.trim() || null, updated_at: new Date().toISOString() };
    const { error: e } = form.id ? await supabase.from('client_credentials').update(payload).eq('id', form.id) : await supabase.from('client_credentials').insert(payload);
    if (e) { setError(e.message); return; }
    setOpened(s => new Set(s).add(payload.client_id));
    setForm(null); void load();
  };
  const remove = async (r: Cred) => { if (!confirm(`Supprimer « ${r.nom} » de ${clientName(r.client_id)} ?\n\nCette action est définitive.`)) return; await supabase.from('client_credentials').delete().eq('id', r.id); void load(); };

  const copyBtn = (value: string, key: string, label: string) => (
    <button type="button" onClick={() => void copy(value, key)} aria-label={label} title={label} className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-900">{copied === key ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}</button>
  );

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title={<span className="inline-flex items-center gap-2">Codes & accès<InfoTip text="Tous les identifiants, mots de passe, clés et codes de vos clients au même endroit : hébergement, nom de domaine, WordPress, emails, Google, réseaux sociaux. Cliquez sur un client pour déplier ses accès. Les valeurs sont masquées par défaut ; affichez-les ou copiez-les en un clic. Visible uniquement par les administrateurs." /></span>}
        subtitle={`${rows.length} code${rows.length > 1 ? 's' : ''} pour ${new Set(rows.map(r => r.client_id)).size} client${new Set(rows.map(r => r.client_id)).size > 1 ? 's' : ''}`}
        actions={<button onClick={() => setForm({ ...empty, client_id: clientFilter })} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800"><Plus className="h-4 w-4" />Nouveau code</button>}
      />
      {error && <p className="mb-4 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative lg:w-80"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Rechercher un client, un code, un site…" className={`${fieldCls} pl-9`} /></div>
        <select value={clientFilter} onChange={e => setClientFilter(e.target.value)} className={`${fieldCls} lg:w-56`}><option value="">Tous les clients</option>{clients.map(c => <option key={c.id} value={c.id}>{formatPrenom(c.prenom)} {formatNom(c.nom)}{c.entreprise ? ` · ${c.entreprise}` : ''}</option>)}</select>
        <div className="flex flex-wrap gap-1.5">{['', ...usedTypes].map(t => <button key={t || 'all'} onClick={() => setType(t)} className={`rounded-full border px-3 py-1 text-[13px] ${type === t ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>{t ? TYPES[t] ?? t : 'Tous'}</button>)}</div>
      </div>

      {loading ? <div className="h-48 animate-pulse rounded-xl bg-slate-50" /> : groups.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center"><KeyRound className="mx-auto mb-3 h-6 w-6 text-slate-300" /><p className="text-sm font-medium text-slate-700">{rows.length ? 'Aucun code ne correspond' : 'Aucun code enregistré'}</p><p className="mt-1 text-sm text-slate-400">{rows.length ? 'Essayez un autre filtre.' : 'Ajoutez le premier avec « Nouveau code ».'}</p></div>
      ) : (
        <div className="space-y-2">
          {groups.map(([cid, list]) => {
            const isOpen = opened.has(cid) || !!search.trim() || clientFilter === cid;
            const logos = [...new Map(list.map(r => { const s = serviceOf(r); return [s?.name ?? r.nom, { s, label: r.nom }]; })).values()];
            return (
              <section key={cid} className={`overflow-hidden rounded-xl border bg-white ${isOpen ? 'border-slate-300' : 'border-slate-200'}`}>
                <button type="button" onClick={() => toggleClient(cid, list)} aria-expanded={isOpen} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50">
                  <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold uppercase text-white">{clientName(cid).split(' ').map(w => w[0]).slice(0, 2).join('')}</span>
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-slate-900">{clientName(cid)}</span><span className="block truncate text-xs text-slate-500">{[clientCompany(cid), `${list.length} accès`].filter(Boolean).join(' · ')}</span></span>
                  <span className="hidden items-center gap-1 sm:flex">{logos.slice(0, 6).map(l => <ServiceLogo key={l.s?.name ?? l.label} service={l.s} label={l.label} size="sm" />)}{logos.length > 6 && <span className="text-xs text-slate-400">+{logos.length - 6}</span>}</span>
                  <ChevronDown className={`h-4 w-4 flex-shrink-0 text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                </button>
                {isOpen && (
                  <div className="border-t border-slate-200 bg-slate-50 p-3">
                    <ul className="grid gap-3 lg:grid-cols-2">
                      {list.map(r => (
                        <li key={r.id} className="min-w-0 rounded-lg border border-slate-200 bg-white p-3">
                          <div className="flex items-center gap-2.5">
                            <ServiceLogo service={serviceOf(r)} label={r.nom} />
                            <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-slate-900">{r.nom}</p><p className="text-xs text-slate-400">{TYPES[r.type] ?? r.type}</p></div>
                            {r.url && <a href={r.url.startsWith('http') ? r.url : `https://${r.url}`} target="_blank" rel="noopener noreferrer" aria-label="Ouvrir le lien" title={r.url} className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-900"><ExternalLink className="h-3.5 w-3.5" /></a>}
                            <button type="button" onClick={() => setForm({ id: r.id, client_id: r.client_id, nom: r.nom, type: r.type, identifiant: r.identifiant ?? '', valeur: r.valeur, url: r.url ?? '', notes: r.notes ?? '' })} aria-label="Modifier" className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-900"><Pencil className="h-3.5 w-3.5" /></button>
                            <button type="button" onClick={() => void remove(r)} aria-label="Supprimer" className="rounded-md p-1.5 text-slate-300 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-3.5 w-3.5" /></button>
                          </div>
                          <dl className="mt-3 grid grid-cols-[6rem_minmax(0,1fr)] items-center gap-x-2 gap-y-1.5 text-sm">
                            <dt className="text-xs text-slate-400">Identifiant</dt>
                            <dd className="flex min-w-0 items-center gap-1">{r.identifiant ? <><span className="truncate text-slate-700" title={r.identifiant}>{r.identifiant}</span>{copyBtn(r.identifiant, `i-${r.id}`, 'Copier l\'identifiant')}</> : <span className="text-slate-300">—</span>}</dd>
                            <dt className="text-xs text-slate-400">Mot de passe / clé</dt>
                            <dd className="flex min-w-0 items-center gap-1">
                              <code className="min-w-0 flex-1 truncate rounded bg-slate-50 px-2 py-1 font-mono text-xs text-slate-800" dir="ltr">{shown.has(r.id) ? r.valeur : '••••••••••••'}</code>
                              <button type="button" onClick={() => toggle(r.id)} aria-label={shown.has(r.id) ? 'Masquer' : 'Afficher'} title={shown.has(r.id) ? 'Masquer' : 'Afficher'} className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-900">{shown.has(r.id) ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}</button>
                              {copyBtn(r.valeur, `v-${r.id}`, 'Copier la valeur')}
                            </dd>
                            {r.url && <><dt className="text-xs text-slate-400">Lien</dt><dd className="truncate text-xs text-slate-600" title={r.url}>{r.url}</dd></>}
                            {r.notes && <><dt className="self-start text-xs text-slate-400">Notes</dt><dd className="whitespace-pre-wrap break-words text-xs text-slate-600">{r.notes}</dd></>}
                          </dl>
                        </li>
                      ))}
                    </ul>
                    <button type="button" onClick={() => setForm({ ...empty, client_id: cid })} className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:border-slate-400 hover:text-slate-900"><Plus className="h-3.5 w-3.5" />Ajouter un accès pour ce client</button>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {form && (
        <div className="fixed inset-0 z-[1200] flex items-end justify-center bg-black/30 p-0 sm:items-center sm:p-4" onClick={() => setForm(null)}>
          <div onClick={e => e.stopPropagation()} className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-2xl bg-white shadow-xl sm:rounded-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3"><h2 className="text-sm font-semibold text-slate-900">{form.id ? 'Modifier le code' : 'Nouveau code'}</h2><button aria-label="Fermer" onClick={() => setForm(null)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button></div>
            <div className="grid gap-4 p-5 sm:grid-cols-2">
              <label className="block sm:col-span-2"><span className="mb-1 block text-[13px] font-medium text-slate-700">Client</span><select value={form.client_id} onChange={e => setForm({ ...form, client_id: e.target.value })} className={fieldCls}><option value="">Choisir…</option>{clients.map(c => <option key={c.id} value={c.id}>{formatPrenom(c.prenom)} {formatNom(c.nom)}{c.entreprise ? ` · ${c.entreprise}` : ''}</option>)}</select></label>
              <div className="sm:col-span-2"><span className="mb-1 block text-[13px] font-medium text-slate-700">Service</span><ServicePicker selected={detectService(form.nom, form.url)} onPick={pickService} /></div>
              <label className="block"><span className="mb-1 block text-[13px] font-medium text-slate-700">Libellé</span><input value={form.nom} onChange={e => setForm({ ...form, nom: e.target.value })} placeholder="OVH, WordPress admin…" className={fieldCls} /></label>
              <label className="block"><span className="mb-1 block text-[13px] font-medium text-slate-700">Type</span><select value={TYPES[form.type] && !FORM_TYPES.includes(form.type) ? form.type : form.type} onChange={e => setForm({ ...form, type: e.target.value })} className={fieldCls}>{[...new Set([...FORM_TYPES, form.type])].map(t => <option key={t} value={t}>{TYPES[t] ?? t}</option>)}</select></label>
              <label className="block"><span className="mb-1 block text-[13px] font-medium text-slate-700">Identifiant</span><input value={form.identifiant} onChange={e => setForm({ ...form, identifiant: e.target.value })} placeholder="Email ou nom d'utilisateur" autoComplete="off" className={fieldCls} /></label>
              <label className="block"><span className="mb-1 block text-[13px] font-medium text-slate-700">Mot de passe / clé / code</span><input value={form.valeur} onChange={e => setForm({ ...form, valeur: e.target.value })} autoComplete="off" className={`${fieldCls} font-mono`} dir="ltr" /></label>
              <label className="block sm:col-span-2"><span className="mb-1 block text-[13px] font-medium text-slate-700">Lien de connexion</span><input value={form.url} onChange={e => setForm({ ...form, url: e.target.value })} placeholder="https://" className={fieldCls} /></label>
              <label className="block sm:col-span-2"><span className="mb-1 block text-[13px] font-medium text-slate-700">Notes</span><textarea rows={2} value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} className={`${fieldCls} resize-none`} /></label>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3"><button onClick={() => setForm(null)} className="rounded-lg px-3.5 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100">Annuler</button><button onClick={() => void save()} disabled={!form.client_id || !form.nom.trim() || !form.valeur.trim()} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-40">Enregistrer</button></div>
          </div>
        </div>
      )}
    </div>
  );
};
