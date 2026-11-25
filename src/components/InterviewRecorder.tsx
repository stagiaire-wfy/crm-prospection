import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Mic, Play, RotateCcw, Sparkles, Square, Trash2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useBrand } from '../contexts/BrandContext';
import { toWavBase64 } from '../lib/audio';

const BUCKET = 'interview-audio';
const SEGMENT_MS = 120_000; // un fichier toutes les 2 minutes : rien n'est perdu si l'onglet se ferme

type Segment = { id: string; ordre: number; storage_path: string; duree_secondes: number; transcript: string | null };
type Pending = { key: number; ordre: number; blob: Blob; seconds: number };
type Props = {
  interviewId: string;
  typeLabel: string;
  titre: string;
  questions: string[];
  onSummary: (text: string) => void;
  onRecordingChange: (recording: boolean) => void;
};

const clock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

// L'erreur renvoyée par la fonction serveur est dans le corps de la réponse.
async function callAi(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke('interview-ai', { body });
  if (!error) return data;
  const res = (error as { context?: Response }).context;
  if (res?.status === 404) throw new Error("La fonction « interview-ai » n'est pas encore déployée sur Supabase.");
  const detail = await res?.json?.().catch(() => null);
  throw new Error(detail?.error ?? error.message);
}

/** Supprime les fichiers audio d'un entretien (à appeler avant de supprimer l'entretien). */
export async function removeInterviewAudio(interviewId: string): Promise<string | null> {
  const { data } = await supabase.from('interview_recordings').select('storage_path').eq('interview_id', interviewId);
  if (!data?.length) return null;
  const { error } = await supabase.storage.from(BUCKET).remove(data.map(r => r.storage_path));
  return error?.message ?? null;
}

export default function InterviewRecorder({ interviewId, typeLabel, titre, questions, onSummary, onRecordingChange }: Props) {
  const { brand } = useBrand();
  const [segments, setSegments] = useState<Segment[]>([]);
  const [override, setOverride] = useState<string | null>(null); // transcription corrigée à la main
  const [summary, setSummary] = useState('');
  const [consent, setConsent] = useState(false);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [processing, setProcessing] = useState(0);
  const [summarizing, setSummarizing] = useState(false);
  const [pending, setPending] = useState<Pending[]>([]);
  const [error, setError] = useState('');
  const [unavailable, setUnavailable] = useState(false);

  const segmentsRef = useRef<Segment[]>([]);
  const overrideRef = useRef<string | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const rotate = useRef<ReturnType<typeof setInterval>>();
  const ticker = useRef<ReturnType<typeof setInterval>>();
  const queue = useRef<Promise<void>>(Promise.resolve()); // les segments sont traités dans l'ordre
  const nextOrdre = useRef(0);
  const saveTimers = useRef<Record<string, { id: ReturnType<typeof setTimeout>; run: () => void }>>({});

  const putSegments = (next: Segment[]) => { segmentsRef.current = [...next].sort((a, b) => a.ordre - b.ordre); setSegments(segmentsRef.current); };
  const assembled = segments.map(s => s.transcript).filter(Boolean).join('\n');
  const transcript = override ?? assembled;

  useEffect(() => {
    void (async () => {
      const [a, b] = await Promise.all([
        supabase.from('interviews').select('transcript, resume_ia').eq('id', interviewId).single(),
        supabase.from('interview_recordings').select('id, ordre, storage_path, duree_secondes, transcript').eq('interview_id', interviewId).order('ordre'),
      ]);
      if (a.error || b.error) { setUnavailable(true); return; }
      overrideRef.current = a.data.transcript; setOverride(a.data.transcript);
      setSummary(a.data.resume_ia ?? ''); onSummary(a.data.resume_ia ?? '');
      const list = (b.data ?? []) as Segment[];
      putSegments(list);
      nextOrdre.current = list.reduce((m, s) => Math.max(m, s.ordre + 1), 0);
    })();
  }, [interviewId]); // eslint-disable-line react-hooks/exhaustive-deps

  const saveField = useCallback(async (field: 'transcript' | 'resume_ia', value: string | null) => {
    const { error: e } = await supabase.from('interviews').update({ [field]: value, updated_at: new Date().toISOString() }).eq('id', interviewId);
    if (e) setError(`Enregistrement impossible : ${e.message}`);
  }, [interviewId]);
  const saveLater = (field: 'transcript' | 'resume_ia', value: string) => {
    clearTimeout(saveTimers.current[field]?.id);
    const run = () => { delete saveTimers.current[field]; void saveField(field, value); };
    saveTimers.current[field] = { id: setTimeout(run, 900), run };
  };

  const transcribe = async (segment: Segment, blob: Blob) => {
    const previous = segmentsRef.current.filter(s => s.ordre < segment.ordre).map(s => s.transcript).filter(Boolean).join('\n').slice(-600);
    const { text } = await callAi({ action: 'transcribe', audio: await toWavBase64(blob), previous });
    const { error: e } = await supabase.from('interview_recordings').update({ transcript: text }).eq('id', segment.id);
    if (e) throw e;
    putSegments(segmentsRef.current.map(s => (s.id === segment.id ? { ...s, transcript: text } : s)));
    if (overrideRef.current != null && text) {
      overrideRef.current = `${overrideRef.current.trimEnd()}\n${text}`.trim(); setOverride(overrideRef.current);
      await saveField('transcript', overrideRef.current);
    }
  };

  const enqueue = (task: () => Promise<void>) => {
    setProcessing(n => n + 1);
    queue.current = queue.current.then(task).catch(e => setError((e as Error).message)).finally(() => setProcessing(n => n - 1));
  };

  const store = async ({ key, ordre, blob, seconds: duration }: Pending) => {
    const ext = blob.type.includes('mp4') ? 'm4a' : 'webm';
    const path = `${brand.id}/${interviewId}/${key}.${ext}`;
    const up = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: blob.type.split(';')[0] || 'audio/webm' });
    const ins = up.error ? null : await supabase.from('interview_recordings')
      .insert({ interview_id: interviewId, ordre, storage_path: path, duree_secondes: duration })
      .select('id, ordre, storage_path, duree_secondes, transcript').single();
    if (up.error || ins!.error) {
      if (!up.error) await supabase.storage.from(BUCKET).remove([path]);
      setPending(p => [...p.filter(x => x.key !== key), { key, ordre, blob, seconds: duration }]);
      throw new Error(`Segment audio non sauvegardé (${(up.error ?? ins!.error)!.message}). Réessayez ou téléchargez-le ci-dessous.`);
    }
    const segment = ins!.data as Segment;
    setPending(p => p.filter(x => x.key !== key));
    putSegments([...segmentsRef.current, segment]);
    await transcribe(segment, blob);
  };

  const startSegment = () => {
    const rec = new MediaRecorder(stream.current!, { audioBitsPerSecond: 32000 });
    const chunks: Blob[] = [];
    const startedAt = Date.now();
    const ordre = nextOrdre.current++;
    rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    rec.onstop = () => {
      const blob = new Blob(chunks, { type: rec.mimeType });
      const duration = Math.round((Date.now() - startedAt) / 1000);
      if (blob.size && duration > 0) enqueue(() => store({ key: startedAt, ordre, blob, seconds: duration }));
    };
    rec.start();
    recorder.current = rec;
  };

  const stop = useCallback(() => {
    clearInterval(rotate.current); clearInterval(ticker.current);
    if (recorder.current?.state === 'recording') recorder.current.stop();
    stream.current?.getTracks().forEach(t => t.stop());
    recorder.current = null; stream.current = null;
    setRecording(false);
  }, []);

  const start = async () => {
    setError('');
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: true });
      startSegment();
    } catch {
      stream.current?.getTracks().forEach(t => t.stop());
      setError("Impossible d'utiliser le micro. Autorisez-le dans le navigateur, puis réessayez.");
      return;
    }
    setSeconds(0); setRecording(true);
    ticker.current = setInterval(() => setSeconds(s => s + 1), 1000);
    // Le nouveau segment démarre avant l'arrêt du précédent, pour ne rien couper.
    rotate.current = setInterval(() => { const old = recorder.current; startSegment(); old?.stop(); }, SEGMENT_MS);
  };

  useEffect(() => { onRecordingChange(recording); }, [recording]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!recording && !processing && !pending.length) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [recording, processing, pending.length]);
  // En quittant la fiche : on finalise le segment en cours et les saisies en attente.
  useEffect(() => () => {
    stop();
    Object.values(saveTimers.current).forEach(t => { clearTimeout(t.id); t.run(); });
  }, [stop]);

  const retranscribe = (segment: Segment) => enqueue(async () => {
    setError('');
    const { data, error: e } = await supabase.storage.from(BUCKET).download(segment.storage_path);
    if (e || !data) throw new Error(e?.message ?? 'Fichier audio introuvable');
    await transcribe(segment, data);
  });

  const listen = async (segment: Segment) => {
    const tab = window.open('', '_blank');
    const { data, error: e } = await supabase.storage.from(BUCKET).createSignedUrl(segment.storage_path, 300);
    if (e || !data) { tab?.close(); setError(e?.message ?? 'Lecture impossible'); return; }
    if (tab) tab.location.href = data.signedUrl;
  };

  const download = (p: Pending) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(p.blob);
    a.download = `entretien-segment-${p.ordre + 1}.${p.blob.type.includes('mp4') ? 'm4a' : 'webm'}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const removeAudio = async () => {
    if (!confirm('Supprimer définitivement tous les fichiers audio de cet entretien ?\n\nLa transcription et le résumé sont conservés.')) return;
    // On fige d'abord le texte, car il est assemblé à partir des segments.
    const { error: te } = await supabase.from('interviews').update({ transcript }).eq('id', interviewId);
    if (te) { setError(te.message); return; }
    overrideRef.current = transcript; setOverride(transcript);
    const fileError = await removeInterviewAudio(interviewId);
    if (fileError) { setError(fileError); return; }
    const { error: e } = await supabase.from('interview_recordings').delete().eq('interview_id', interviewId);
    if (e) { setError(e.message); return; }
    putSegments([]);
  };

  const summarize = async () => {
    if (summary.trim() && !confirm('Remplacer le résumé actuel par un nouveau ?')) return;
    setSummarizing(true); setError('');
    try {
      const { summary: next } = await callAi({ action: 'summarize', transcript, type: typeLabel, titre, questions });
      setSummary(next); onSummary(next);
      await saveField('resume_ia', next);
    } catch (e) { setError((e as Error).message); }
    setSummarizing(false);
  };

  if (unavailable) return <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">L'enregistrement n'est pas encore activé dans la base de données : appliquez la migration « 20260920000020_interview_recordings.sql » dans Supabase.</p>;

  const supported = typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
  const area = 'w-full resize-y rounded-lg border border-slate-200 px-3 py-2 text-sm placeholder:text-slate-300 focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-200';
  const secondary = 'inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50';
  const total = segments.reduce((s, x) => s + x.duree_secondes, 0);

  return (
    <div className="space-y-5">
      {error && <p role="alert" className="rounded-lg bg-red-50 px-4 py-2.5 text-sm text-red-700">{error}</p>}

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="text-sm font-semibold text-slate-900">1. Enregistrer la conversation</h3>
        <p className="mt-1 text-xs text-slate-500">Seul le micro est capté : en visio, utilisez les haut-parleurs (pas un casque) pour entendre les deux personnes. L'audio est envoyé à un service d'IA en ligne (OpenRouter, modèle Google) pour la transcription.</p>
        {!supported ? <p className="mt-3 rounded-lg bg-amber-50 px-4 py-2.5 text-sm text-amber-800">Ce navigateur ne permet pas d'enregistrer. Utilisez Chrome, Edge ou Safari récent.</p> : (
          <>
            <label className="mt-3 flex items-start gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={consent} disabled={recording} onChange={e => setConsent(e.target.checked)} className="mt-0.5 h-4 w-4 rounded border-slate-300" />
              Toutes les personnes présentes sont informées et d'accord pour être enregistrées et retranscrites par une IA.
            </label>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              {recording ? (
                <button type="button" onClick={stop} className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700"><Square className="h-3.5 w-3.5 fill-current" />Arrêter</button>
              ) : (
                <button type="button" onClick={() => void start()} disabled={!consent} className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"><Mic className="h-4 w-4" />Démarrer l'enregistrement</button>
              )}
              {recording && <span className="inline-flex items-center gap-2 text-sm font-medium tabular-nums text-red-700"><span className="h-2.5 w-2.5 animate-pulse rounded-full bg-red-600" />{clock(seconds)}</span>}
              {processing > 0 && <span className="text-xs text-slate-500">Sauvegarde et transcription en cours…</span>}
            </div>
          </>
        )}

        {pending.map(p => (
          <div key={p.key} className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
            <span className="mr-auto">Segment {p.ordre + 1} non sauvegardé ({clock(p.seconds)})</span>
            <button type="button" className={secondary} onClick={() => { setError(''); enqueue(() => store(p)); }}><RotateCcw className="h-3.5 w-3.5" />Réessayer</button>
            <button type="button" className={secondary} onClick={() => download(p)}><Download className="h-3.5 w-3.5" />Télécharger</button>
          </div>
        ))}

        {segments.length > 0 && (
          <div className="mt-4">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-slate-500">{segments.length} segment{segments.length > 1 ? 's' : ''} · {clock(total)}</p>
              <button type="button" onClick={() => void removeAudio()} disabled={recording || processing > 0} className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-red-600 disabled:opacity-40"><Trash2 className="h-3.5 w-3.5" />Supprimer l'audio</button>
            </div>
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {segments.map((s, i) => (
                <li key={s.id} className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
                  <span className="mr-auto text-slate-700">Segment {i + 1} <span className="text-xs tabular-nums text-slate-400">{clock(s.duree_secondes)}</span></span>
                  {s.transcript == null && <span className="text-xs text-amber-700">Pas encore retranscrit</span>}
                  <button type="button" className={secondary} onClick={() => void listen(s)}><Play className="h-3.5 w-3.5" />Écouter</button>
                  {s.transcript == null && <button type="button" className={secondary} disabled={processing > 0} onClick={() => retranscribe(s)}><RotateCcw className="h-3.5 w-3.5" />Retranscrire</button>}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="mb-2 text-sm font-semibold text-slate-900">2. Transcription</h3>
        <textarea
          aria-label="Transcription"
          value={transcript}
          readOnly={recording || processing > 0}
          onChange={e => { overrideRef.current = e.target.value; setOverride(e.target.value); saveLater('transcript', e.target.value); }}
          rows={10}
          placeholder="Le texte apparaît ici, par tranche de 2 minutes. Vous pouvez aussi coller une transcription."
          className={area}
        />
        <p className="mt-1 text-xs text-slate-400">Relisez et corrigez les noms propres et les chiffres avant de générer le résumé. La modification est possible une fois la transcription terminée.</p>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900">3. Résumé réorganisé par l'IA</h3>
          <button type="button" onClick={() => void summarize()} disabled={!transcript.trim() || recording || processing > 0 || summarizing} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-40"><Sparkles className="h-4 w-4" />{summarizing ? 'Rédaction…' : summary ? 'Régénérer' : 'Générer le résumé'}</button>
        </div>
        <textarea
          aria-label="Résumé"
          value={summary}
          onChange={e => { setSummary(e.target.value); onSummary(e.target.value); saveLater('resume_ia', e.target.value); }}
          rows={12}
          placeholder="Résumé, points clés, réponses aux questions préparées, suites à donner…"
          className={area}
        />
      </section>
    </div>
  );
}
