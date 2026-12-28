import React, { useCallback, useEffect, useState } from 'react';
import { Download, ExternalLink, Eye, FileText, Globe, Loader2, Trash2, Upload, X } from 'lucide-react';
import { supabase } from '../../lib/supabase';



// Rapports d'un client : on les dépose (PDF, page HTML ou lien), on les lit à l'écran, on ouvre le PDF.
type Report = { id: string; titre: string; periode_fin: string; pdf_path: string | null; html_path: string | null; url: string | null; created_at: string };
type View = { report: Report; kind: 'html' | 'pdf' | 'link'; src: string };

const field = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm placeholder:text-slate-400 focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-200';
const ghost = 'inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50';
const thisMonth = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
const monthLabel = (day: string) => new Date(`${day.slice(0, 7)}-15T12:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
const MAX_BYTES = 20 * 1024 * 1024;

export const ReportsTab: React.FC<{ clientId: string; clientEmail?: string | null }> = ({ clientId }) => {
  const [reports, setReports] = useState<Report[]>([]);
  const [month, setMonth] = useState(thisMonth());
  const [title, setTitle] = useState('');
  const [pdf, setPdf] = useState<File | null>(null);
  const [html, setHtml] = useState<File | null>(null);
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [view, setView] = useState<View | null>(null);
  const [formKey, setFormKey] = useState(0);

  const load = useCallback(async () => {
    const { data, error: e } = await supabase.from('client_reports').select('id, titre, periode_fin, pdf_path, html_path, url, created_at').eq('client_id', clientId).order('periode_fin', { ascending: false }).order('created_at', { ascending: false });
    if (e) setError(/html_path|url/.test(e.message) ? "La base de données n'est pas à jour : la migration des rapports doit être appliquée." : e.message);
    else setReports((data ?? []) as Report[]);
  }, [clientId]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => () => { if (view && view.src.startsWith('blob:')) URL.revokeObjectURL(view.src); }, [view]);

  const generate = async () => {
    setBusy(true);setError('');
    try {const {generateMonthlyReport,downloadReport}=await import('../reports/generate');const result=await generateMonthlyReport(clientId,month);downloadReport(result.blob,result.filename);await load();if(result.warning)setError(result.warning);}
    catch(e){setError(`Génération impossible — ${(e as Error).message}`);}finally{setBusy(false);}
  };
  const deposit = async (event: React.FormEvent) => {
    event.preventDefault();
    const url = link.trim();
    if (!pdf && !html && !url) { setError('Ajoutez un PDF, une page HTML ou un lien.'); return; }
    if (url && !/^https:\/\/\S+$/i.test(url)) { setError('Le lien doit commencer par https://'); return; }
    if ([pdf, html].some(f => f && f.size > MAX_BYTES)) { setError('20 Mo maximum par fichier.'); return; }
    setBusy(true); setError('');
    const uploaded: string[] = [];
    try {
      const upload = async (file: File, extension: string, contentType: string) => {
        const path = `clients/${clientId}/rapports/${crypto.randomUUID()}.${extension}`;
        const { error: e } = await supabase.storage.from('documents').upload(path, file, { contentType, upsert: false });
        if (e) throw new Error(e.message);
        uploaded.push(path);
        return path;
      };
      const pdfPath = pdf ? await upload(pdf, 'pdf', 'application/pdf') : null;
      const htmlPath = html ? await upload(html, 'html', 'text/html') : null;
      const [year, m] = month.split('-').map(Number);
      const { error: e } = await supabase.from('client_reports').insert({
        client_id: clientId, titre: title.trim() || `Rapport ${monthLabel(`${month}-01`)}`,
        periode_debut: `${month}-01`, periode_fin: `${month}-${new Date(year, m, 0).getDate()}`,
        pdf_path: pdfPath, html_path: htmlPath, url: url || null, taille: pdf?.size ?? html?.size ?? null,
      });
      if (e) throw new Error(e.message);
      setTitle(''); setPdf(null); setHtml(null); setLink(''); setFormKey(k => k + 1);
      await load();
    } catch (e) {
      if (uploaded.length) await supabase.storage.from('documents').remove(uploaded);
      setError(`Dépôt impossible : ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const fileOf = async (path: string) => {
    const { data, error: e } = await supabase.storage.from('documents').download(path);
    if (e || !data) throw new Error(e?.message ?? 'fichier introuvable');
    return data;
  };
  const open = async (report: Report) => {
    setError('');
    try {
      if (report.html_path) setView({ report, kind: 'html', src: await (await fileOf(report.html_path)).text() });
      else if (report.url) setView({ report, kind: 'link', src: report.url });
      else setView({ report, kind: 'pdf', src: URL.createObjectURL(new Blob([await fileOf(report.pdf_path!)], { type: 'application/pdf' })) });
    } catch (e) { setError(`Ouverture impossible : ${(e as Error).message}`); }
  };
  const openPdf = async (report: Report) => {
    const tab = window.open('', '_blank'); // ouvert au clic, sinon le navigateur le bloque
    if (tab) tab.opener = null;
    try {
      const url = URL.createObjectURL(new Blob([await fileOf(report.pdf_path!)], { type: 'application/pdf' }));
      if (tab) tab.location.href = url; else window.location.href = url;
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) { tab?.close(); setError(`Ouverture impossible : ${(e as Error).message}`); }
  };
  const downloadPdf = async (report: Report) => {
    try {
      const url = URL.createObjectURL(await fileOf(report.pdf_path!));
      const a = document.createElement('a');
      a.href = url; a.download = `${report.titre.replace(/[^\p{L}\p{N}-]+/gu, '_')}.pdf`; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (e) { setError(`Téléchargement impossible : ${(e as Error).message}`); }
  };
  const remove = async (report: Report) => {
    if (!confirm(`Supprimer définitivement le rapport « ${report.titre} » ?`)) return;
    const { error: e } = await supabase.from('client_reports').delete().eq('id', report.id);
    if (e) { setError(e.message); return; }
    const files = [report.pdf_path, report.html_path].filter((p): p is string => Boolean(p));
    if (files.length) await supabase.storage.from('documents').remove(files);
    await load();
  };

  const fileInput = (label: string, hint: string, accept: string, file: File | null, set: (f: File | null) => void) => (
    <label className="block cursor-pointer rounded-lg border border-dashed border-slate-300 px-3 py-3 text-sm hover:border-slate-400 hover:bg-slate-50">
      <span className="flex items-center gap-2 font-medium text-slate-700"><Upload className="h-4 w-4 text-slate-400" />{label}</span>
      <span className="mt-1 block truncate text-xs text-slate-400">{file ? file.name : hint}</span>
      <input type="file" accept={accept} className="sr-only" onChange={e => set(e.target.files?.[0] ?? null)} />
    </label>
  );

  return (
    <div className="space-y-5">
      {error && <p role="alert" className="rounded-lg bg-red-50 px-4 py-2.5 text-sm text-red-700">{error}</p>}

      <section className="rounded-xl bg-slate-900 p-5 text-white"><h3 className="font-semibold">Votre rapport mensuel WebFitYou</h3><p className="my-2 text-sm text-slate-300">Sites, performance, SEO, GEO et calendrier. Le PDF est archivé et téléchargé en un clic.</p><div className="flex flex-wrap gap-3"><input aria-label="Mois à générer" type="month" className="rounded-lg border p-2 text-slate-900" value={month} onChange={e=>setMonth(e.target.value)}/><button disabled={busy||!month} onClick={()=>void generate()} className="rounded-lg bg-blue-600 px-4 py-2 text-sm disabled:opacity-50">{busy?'Génération…':'Générer le PDF'}</button></div></section>
      <form key={formKey} onSubmit={deposit} className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="text-sm font-semibold text-slate-900">Déposer un rapport</h3>
        <div className="grid gap-3 sm:grid-cols-[12rem_1fr]">
          <input type="month" required value={month} onChange={e => setMonth(e.target.value)} aria-label="Mois du rapport" className={field} />
          <input value={title} onChange={e => setTitle(e.target.value)} aria-label="Titre" placeholder={`Rapport ${monthLabel(`${month}-01`)}`} className={field} />
        </div>
        <div className="grid gap-3 lg:grid-cols-3">
          {fileInput('PDF', 'Le document à ouvrir ou transmettre', 'application/pdf,.pdf', pdf, setPdf)}
          {fileInput('Page HTML', 'Vue interactive (artefact Claude exporté)', 'text/html,.html,.htm', html, setHtml)}
          <input value={link} onChange={e => setLink(e.target.value)} aria-label="Lien en ligne" placeholder="Ou un lien en ligne : https://…" className={field} />
        </div>
        <div className="flex justify-end"><button type="submit" disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50">{busy && <Loader2 className="h-4 w-4 animate-spin" />}Déposer</button></div>
      </form>

      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4"><h3 className="text-sm font-semibold text-slate-900">Rapports ({reports.length})</h3></div>
        {reports.length === 0 ? <p className="px-5 py-12 text-center text-sm text-slate-400">Aucun rapport pour ce client.</p> : (
          <ul className="divide-y divide-slate-100">
            {reports.map(r => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">{r.html_path || r.url ? <Globe className="h-4 w-4" /> : <FileText className="h-4 w-4" />}</span>
                <button type="button" onClick={() => void open(r)} className="min-w-[12rem] flex-1 text-left">
                  <span className="block truncate text-sm font-medium text-slate-900 hover:underline">{r.titre}</span>
                  <span className="block text-xs text-slate-500">{monthLabel(r.periode_fin)} · déposé le {new Date(r.created_at).toLocaleDateString('fr-FR')}</span>
                </button>
                <button type="button" onClick={() => void open(r)} className={ghost}><Eye className="h-4 w-4" />Voir</button>
                {r.pdf_path && <button type="button" onClick={() => void openPdf(r)} className={ghost}><FileText className="h-4 w-4" />Ouvrir le PDF</button>}
                {r.pdf_path && <button type="button" onClick={() => void downloadPdf(r)} aria-label="Télécharger le PDF" title="Télécharger le PDF" className="rounded-md p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-900"><Download className="h-4 w-4" /></button>}
                <button type="button" onClick={() => void remove(r)} aria-label={`Supprimer ${r.titre}`} title="Supprimer" className="rounded-md p-2 text-slate-300 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {view && (
        <div className="fixed inset-0 z-[1300] flex justify-end bg-slate-900/40" onClick={() => setView(null)}>
          <div onClick={e => e.stopPropagation()} className="flex h-full w-full flex-col bg-white shadow-2xl lg:w-[70vw]">
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-4 py-3">
              <p className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-900">{view.report.titre}</p>
              {view.report.url && <a href={view.report.url} target="_blank" rel="noopener noreferrer" className={ghost}><ExternalLink className="h-4 w-4" />Ouvrir en ligne</a>}
              {view.report.pdf_path && <button type="button" onClick={() => void openPdf(view.report)} className={ghost}><FileText className="h-4 w-4" />Ouvrir le PDF</button>}
              <button type="button" aria-label="Fermer" onClick={() => setView(null)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button>
            </div>
            {view.kind === 'link' && <p className="bg-slate-50 px-4 py-2 text-xs text-slate-500">Certains sites (dont les artefacts claude.ai) refusent de s'afficher ici : utilisez alors « Ouvrir en ligne ».</p>}
            {/* La page HTML tourne isolée du CRM : ses scripts n'ont accès ni à la session ni aux données. */}
            {view.kind === 'html' && <iframe title={view.report.titre} sandbox="allow-scripts allow-popups" srcDoc={view.src} className="min-h-0 w-full flex-1 border-0" />}
            {view.kind === 'link' && <iframe title={view.report.titre} sandbox="allow-scripts allow-same-origin allow-popups" src={view.src} referrerPolicy="no-referrer" className="min-h-0 w-full flex-1 border-0" />}
            {view.kind === 'pdf' && <iframe title={view.report.titre} src={view.src} className="min-h-0 w-full flex-1 border-0 bg-slate-100" />}
          </div>
        </div>
      )}
    </div>
  );
};
