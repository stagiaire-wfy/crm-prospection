// @ts-nocheck -- code importé de Crm-wfy, typage à nettoyer progressivement
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Download, Eye, FilePlus2, FileText, Loader2, Send, Trash2, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import InfoTip from '../../ui/InfoTip';
import { collectReportData, dateFr, isoDay, presetRange, SECTIONS, type Range, type SectionId } from '../reports/data';
import { renderReportPdf } from '../reports/pdf';
import { sendReportByEmail } from '../services/documents.service';

type Report = { id: string; titre: string; periode_debut: string; periode_fin: string; sections: string[]; commentaire: string | null; pdf_path: string; taille: number | null; statut: 'enregistre' | 'envoye'; sent_at: string | null; sent_to: string | null; created_by: string | null; created_at: string };
type Event = { id: string; report_id: string; type: string; detail: string | null; user_id: string | null; created_at: string };
const PRESETS = [{ id: 30, label: '30 jours' }, { id: 90, label: '3 mois' }, { id: 180, label: '6 mois' }, { id: 365, label: '12 mois' }];
const EVENT_LABEL: Record<string, string> = { genere: 'Rapport généré et enregistré', apercu: 'Aperçu ouvert', telecharge: 'PDF téléchargé', envoye: 'Envoyé au client', erreur_envoi: 'Échec de l\'envoi' };
const kb = (n: number | null) => (n == null ? '' : n > 1048576 ? `${(n / 1048576).toFixed(1)} Mo` : `${Math.round(n / 1024)} Ko`);
const when = (iso: string) => new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const field = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm placeholder:text-slate-400 focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-200';

export const ReportsTab: React.FC<{ clientId: string; clientEmail?: string | null }> = ({ clientId, clientEmail }) => {
  const [titre, setTitre] = useState("Rapport d'activité");
  const [preset, setPreset] = useState<number | 'custom'>(90);
  const [range, setRange] = useState<Range>(presetRange(90));
  const [sections, setSections] = useState<SectionId[]>(SECTIONS.filter(s => s.default).map(s => s.id));
  const [commentaire, setCommentaire] = useState('');
  const [busy, setBusy] = useState<'' | 'preview' | 'save' | 'send'>('');
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<{ url: string; blob: Blob; report: Report | null; params: { titre: string; range: Range; sections: SectionId[]; commentaire: string } } | null>(null);
  const [reports, setReports] = useState<Report[]>([]);
  const [events, setEvents] = useState<Event[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [open, setOpen] = useState<string | null>(null);
  const [sendTo, setSendTo] = useState<{ report: Report; email: string } | null>(null);
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    const [r, p] = await Promise.all([supabase.from('client_reports').select('*').eq('client_id', clientId).order('created_at', { ascending: false }), supabase.from('profiles').select('id, full_name, email')]);
    if (r.error) { setError(r.error.message); return; }
    setReports(r.data ?? []); setNames(Object.fromEntries((p.data ?? []).map(x => [x.id, x.full_name || x.email])));
    const ids = (r.data ?? []).map(x => x.id);
    if (ids.length) { const e = await supabase.from('client_report_events').select('*').in('report_id', ids).order('created_at', { ascending: false }); setEvents(e.data ?? []); } else setEvents([]);
  }, [clientId]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview.url); }, [preview]);

  const log = (reportId: string, type: string, detail?: string) => supabase.from('client_report_events').insert({ report_id: reportId, type, detail: detail ?? null });
  const periodLabel = (a: string, b: string) => `${dateFr(a)} au ${dateFr(b)}`;
  const toggleSection = (id: SectionId) => setSections(s => (s.includes(id) ? s.filter(x => x !== id) : [...s, id]));
  const params = { titre, range, sections, commentaire };

  const makePreview = async () => {
    setBusy('preview'); setError('');
    try {
      const data = await collectReportData(clientId, range, sections, commentaire, titre);
      const blob = await renderReportPdf(data);
      setPreview({ url: URL.createObjectURL(blob), blob, report: null, params });
    } catch (e) { setError(`Génération impossible : ${e.message}`); }
    setBusy('');
  };

  const saveReport = async (): Promise<Report | null> => {
    if (!preview) return null;
    if (preview.report) return preview.report;
    setBusy('save'); setError('');
    try {
      const path = `clients/${clientId}/rapports/rapport_${Date.now()}.pdf`;
      const { error: uErr } = await supabase.storage.from('documents').upload(path, preview.blob, { contentType: 'application/pdf', upsert: false });
      if (uErr) throw new Error(uErr.message);
      const p = preview.params;
      const { data, error: iErr } = await supabase.from('client_reports').insert({ client_id: clientId, titre: p.titre || "Rapport d'activité", periode_debut: p.range.from, periode_fin: p.range.to, sections: p.sections, commentaire: p.commentaire || null, pdf_path: path, taille: preview.blob.size }).select('*').single();
      if (iErr) { await supabase.storage.from('documents').remove([path]); throw new Error(iErr.message); }
      await log(data.id, 'genere', `${periodLabel(p.range.from, p.range.to)} · ${p.sections.length} section(s)`);
      setPreview(cur => cur && { ...cur, report: data });
      setNotice('Rapport enregistré dans le CRM.'); void load();
      setBusy(''); return data;
    } catch (e) { setError(`Enregistrement impossible : ${e.message}`); setBusy(''); return null; }
  };

  const saveBlobAs = (blob: Blob, name: string) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${name.replace(/[^\w-]+/g, '_')}.pdf`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
  const download = async () => { if (!preview) return; saveBlobAs(preview.blob, preview.params.titre); if (preview.report) { await log(preview.report.id, 'telecharge'); void load(); } };
  const openSaved = async (r: Report, mode: 'voir' | 'telecharger') => {
    const { data, error: e } = await supabase.storage.from('documents').download(r.pdf_path);
    if (e || !data) { setError(`Fichier introuvable : ${e?.message ?? ''}`); return; }
    await log(r.id, mode === 'voir' ? 'apercu' : 'telecharge'); void load();
    if (mode === 'telecharger') saveBlobAs(data, `${r.titre}_${r.periode_fin}`);
    else setPreview({ url: URL.createObjectURL(data), blob: data, report: r, params: { titre: r.titre, range: { from: r.periode_debut, to: r.periode_fin }, sections: r.sections as SectionId[], commentaire: r.commentaire ?? '' } });
  };
  const removeReport = async (r: Report) => {
    if (!confirm(`Supprimer le rapport « ${r.titre} » (${periodLabel(r.periode_debut, r.periode_fin)}) ?\n\nLe PDF et son historique seront supprimés. Cette action est définitive.`)) return;
    await supabase.storage.from('documents').remove([r.pdf_path]);
    await supabase.from('client_reports').delete().eq('id', r.id); void load();
  };
  const doSend = async () => {
    if (!sendTo) return;
    setBusy('send'); setError('');
    try {
      const r = sendTo.report;
      await sendReportByEmail({ reportId: r.id, clientId, to: sendTo.email.trim(), titre: r.titre, periode: periodLabel(r.periode_debut, r.periode_fin), pdfPath: r.pdf_path });
      setNotice(`Rapport envoyé à ${sendTo.email.trim()}.`); setSendTo(null); setPreview(null);
    } catch (e) { setError(`Envoi impossible : ${e.message}`); }
    setBusy(''); void load();
  };
  const saveAndSend = async () => { const r = await saveReport(); if (r) setSendTo({ report: r, email: clientEmail ?? '' }); };
  const eventsOf = useMemo(() => (id: string) => events.filter(e => e.report_id === id), [events]);

  return (
    <div className="space-y-6">
      {(notice || error) && <p className={`rounded-lg px-4 py-2.5 text-sm ${error ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'}`}>{error || notice}</p>}

      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4"><h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">Nouveau rapport<InfoTip text="Génère un PDF clair pour votre client, avec les statistiques de la période. Vous le prévisualisez d'abord, puis vous l'enregistrez dans le CRM et/ou l'envoyez en un clic. Chaque étape est tracée." /></h3></div>
        <div className="grid gap-5 p-5 lg:grid-cols-2">
          <div className="space-y-4">
            <label className="block"><span className="mb-1 block text-[13px] font-medium text-slate-700">Titre du rapport</span><input className={field} value={titre} onChange={e => setTitre(e.target.value)} /></label>
            <div>
              <span className="mb-1 block text-[13px] font-medium text-slate-700">Période</span>
              <div className="flex flex-wrap gap-1.5">{PRESETS.map(p => <button key={p.id} onClick={() => { setPreset(p.id); setRange(presetRange(p.id)); }} className={`rounded-full border px-3 py-1 text-[13px] ${preset === p.id ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>{p.label}</button>)}<button onClick={() => setPreset('custom')} className={`rounded-full border px-3 py-1 text-[13px] ${preset === 'custom' ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>Personnalisée</button></div>
              <div className="mt-2 flex items-center gap-2 text-sm text-slate-500"><input type="date" className={`${field} !w-auto`} value={range.from} max={range.to} onChange={e => { setPreset('custom'); setRange({ ...range, from: e.target.value }); }} />au<input type="date" className={`${field} !w-auto`} value={range.to} min={range.from} max={isoDay(new Date())} onChange={e => { setPreset('custom'); setRange({ ...range, to: e.target.value }); }} /></div>
            </div>
            <label className="block"><span className="mb-1 flex items-center gap-1.5 text-[13px] font-medium text-slate-700">Mot de l'équipe<span className="font-normal text-slate-400">(facultatif)</span><InfoTip text="Un court message personnel affiché en début de rapport : contexte, bonnes nouvelles, prochaines étapes." /></span><textarea rows={4} className={`${field} resize-none`} value={commentaire} onChange={e => setCommentaire(e.target.value)} placeholder="Très bon trimestre, le trafic progresse grâce aux nouveaux articles…" /></label>
          </div>
          <div>
            <span className="mb-1 block text-[13px] font-medium text-slate-700">Contenu du rapport</span>
            <ul className="space-y-0.5">{SECTIONS.map(s => { const on = sections.includes(s.id); return (
              <li key={s.id}><button onClick={() => toggleSection(s.id)} className="flex w-full items-start gap-3 rounded-lg px-2 py-2 text-left hover:bg-slate-50"><span className={`mt-0.5 flex h-4 w-4 flex-shrink-0 items-center justify-center rounded border ${on ? 'border-slate-900 bg-slate-900' : 'border-slate-300'}`}>{on && <Check className="h-3 w-3 text-white" />}</span><span><span className="block text-sm text-slate-900">{s.label}</span><span className="block text-xs text-slate-400">{s.info}</span></span></button></li>
            ); })}</ul>
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-5 py-3">
          <button onClick={() => void makePreview()} disabled={busy !== '' || sections.length === 0} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-40">{busy === 'preview' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}Aperçu du rapport</button>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4"><h3 className="text-sm font-semibold text-slate-900">Rapports enregistrés ({reports.length})</h3></div>
        {reports.length === 0 ? <p className="px-5 py-12 text-center text-sm text-slate-400">Aucun rapport enregistré pour ce client.</p> : (
          <ul className="divide-y divide-slate-100">
            {reports.map(r => (
              <li key={r.id}>
                <div className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center">
                  <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600"><FileText className="h-4 w-4" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-900">{r.titre}</p>
                    <p className="text-xs text-slate-500">{periodLabel(r.periode_debut, r.periode_fin)} · {kb(r.taille)}</p>
                    <p className="text-xs text-slate-400">Créé le {when(r.created_at)}{r.created_by && names[r.created_by] ? ` par ${names[r.created_by]}` : ''}</p>
                  </div>
                  <span className={`inline-flex w-fit rounded-md px-2 py-0.5 text-xs font-medium ${r.statut === 'envoye' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>{r.statut === 'envoye' ? `Envoyé le ${new Date(r.sent_at!).toLocaleDateString('fr-FR')}` : 'Enregistré'}</span>
                  <div className="flex items-center gap-0.5">
                    <button onClick={() => void openSaved(r, 'voir')} title="Voir" aria-label="Voir" className="rounded-md p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-900"><Eye className="h-4 w-4" /></button>
                    <button onClick={() => void openSaved(r, 'telecharger')} title="Télécharger" aria-label="Télécharger" className="rounded-md p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-900"><Download className="h-4 w-4" /></button>
                    <button onClick={() => setSendTo({ report: r, email: r.sent_to ?? clientEmail ?? '' })} title={r.statut === 'envoye' ? 'Renvoyer' : 'Envoyer au client'} aria-label="Envoyer au client" className="rounded-md p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-900"><Send className="h-4 w-4" /></button>
                    <button onClick={() => void removeReport(r)} title="Supprimer" aria-label="Supprimer" className="rounded-md p-2 text-slate-300 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                    <button onClick={() => setOpen(open === r.id ? null : r.id)} title="Historique" aria-label="Historique" className="rounded-md p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-900">{open === r.id ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}</button>
                  </div>
                </div>
                {open === r.id && (
                  <div className="border-t border-slate-100 bg-slate-50/60 px-5 py-3"><p className="mb-2 text-xs font-medium text-slate-500">Historique de ce rapport</p>
                    <ul className="space-y-1.5">{eventsOf(r.id).map(e => <li key={e.id} className="flex flex-wrap items-baseline gap-x-3 text-xs"><span className="w-36 flex-shrink-0 tabular-nums text-slate-400">{when(e.created_at)}</span><span className={e.type === 'erreur_envoi' ? 'text-red-600' : 'text-slate-700'}>{EVENT_LABEL[e.type] ?? e.type}{e.detail ? ` · ${e.detail}` : ''}</span><span className="text-slate-400">{e.user_id && names[e.user_id] ? names[e.user_id] : ''}</span></li>)}</ul></div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {preview && (
        <div className="fixed inset-0 z-[1300] flex flex-col bg-slate-900/60 p-3 sm:p-6" onClick={() => setPreview(null)}>
          <div onClick={e => e.stopPropagation()} className="mx-auto flex h-full w-full max-w-5xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl">
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-4 py-3">
              <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-slate-900">{preview.params.titre}</p><p className="text-xs text-slate-400">{periodLabel(preview.params.range.from, preview.params.range.to)}{preview.report ? ' · enregistré dans le CRM' : ' · aperçu non enregistré'}</p></div>
              <button onClick={() => void download()} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"><Download className="h-4 w-4" />Télécharger</button>
              {!preview.report && <button onClick={() => void saveReport()} disabled={busy !== ''} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">{busy === 'save' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FilePlus2 className="h-4 w-4" />}Enregistrer dans le CRM</button>}
              <button onClick={() => (preview.report ? setSendTo({ report: preview.report, email: preview.report.sent_to ?? clientEmail ?? '' }) : void saveAndSend())} disabled={busy !== ''} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"><Send className="h-4 w-4" />{preview.report ? 'Envoyer au client' : 'Enregistrer et envoyer'}</button>
              <button aria-label="Fermer" onClick={() => setPreview(null)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button>
            </div>
            <iframe title="Aperçu du rapport" src={preview.url} className="min-h-0 w-full flex-1 bg-slate-100" />
          </div>
        </div>
      )}

      {sendTo && (
        <div className="fixed inset-0 z-[1400] flex items-center justify-center bg-black/40 p-4" onClick={() => busy !== 'send' && setSendTo(null)}>
          <div onClick={e => e.stopPropagation()} className="w-full max-w-md rounded-xl bg-white shadow-xl">
            <div className="border-b border-slate-200 px-5 py-4"><h3 className="text-sm font-semibold text-slate-900">Envoyer le rapport au client</h3><p className="mt-0.5 text-xs text-slate-500">{sendTo.report.titre} · {periodLabel(sendTo.report.periode_debut, sendTo.report.periode_fin)}</p></div>
            <div className="space-y-3 px-5 py-4"><label className="block"><span className="mb-1 block text-[13px] font-medium text-slate-700">Destinataire</span><input type="email" className={field} value={sendTo.email} onChange={e => setSendTo({ ...sendTo, email: e.target.value })} placeholder="client@exemple.com" /></label><p className="text-xs text-slate-400">Le PDF est joint à l'email. L'envoi sera inscrit dans l'historique du rapport.</p></div>
            <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3"><button onClick={() => setSendTo(null)} disabled={busy === 'send'} className="rounded-lg px-3.5 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100">Annuler</button><button onClick={() => void doSend()} disabled={busy === 'send' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(sendTo.email.trim())} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-40">{busy === 'send' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}Envoyer</button></div>
          </div>
        </div>
      )}
    </div>
  );
};
