import { useEffect, useState } from 'react';
import { Loader2, RefreshCw, Sparkles, Square, Undo2, Volume2, Wand2 } from 'lucide-react';
import { Suggestion, call } from './api';

// Bouton « Réécrire en plus professionnel » avec retour au texte d'origine.
export function RewriteButton({ text, threadId, onChange, onError }: { text: string; threadId?: string; onChange: (text: string) => void; onError: (message: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [previous, setPrevious] = useState<{ before: string; after: string } | null>(null);

  const rewrite = async () => {
    setBusy(true);
    const r = await call<{ text: string }>({ action: 'ai_rewrite', text, id: threadId });
    setBusy(false);
    if (r.error) { onError(r.error); return; }
    setPrevious({ before: text, after: r.text });
    onChange(r.text);
  };

  return (
    <span className="inline-flex items-center gap-1">
      <button type="button" onClick={() => void rewrite()} disabled={busy || !text.trim()} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}Réécrire en plus pro
      </button>
      {previous && previous.after === text && (
        <button type="button" onClick={() => { onChange(previous.before); setPrevious(null); }} className="inline-flex items-center gap-1 rounded-lg px-2 py-2 text-xs font-medium text-slate-500 hover:bg-slate-100"><Undo2 className="h-3.5 w-3.5" />Mon texte</button>
      )}
    </span>
  );
}

// Lecture à voix haute par la synthèse vocale du navigateur (rien n'est envoyé à un service).
export function ReadAloud({ text }: { text: string }) {
  const [speaking, setSpeaking] = useState(false);
  useEffect(() => () => window.speechSynthesis?.cancel(), []);
  if (!('speechSynthesis' in window)) return null;

  const toggle = () => {
    window.speechSynthesis.cancel();
    if (speaking) { setSpeaking(false); return; }
    // Découpage en phrases : les longues lectures sont coupées par certains navigateurs.
    const sentences = text.slice(0, 6000).match(/[^.!?\n]+[.!?]*/g)?.map(s => s.trim()).filter(Boolean) ?? [];
    const lang = /[֐-׿]/.test(text) ? 'he-IL' : 'fr-FR';
    sentences.forEach((sentence, index) => {
      const utterance = new SpeechSynthesisUtterance(sentence);
      utterance.lang = lang;
      if (index === sentences.length - 1) utterance.onend = () => setSpeaking(false);
      window.speechSynthesis.speak(utterance);
    });
    setSpeaking(sentences.length > 0);
  };

  return (
    <button type="button" onClick={toggle} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100">
      {speaking ? <><Square className="h-3.5 w-3.5" />Arrêter</> : <><Volume2 className="h-4 w-4" />Écouter</>}
    </button>
  );
}

export default function Assistant({ threadId, onUse }: { threadId: string; onUse: (text: string) => void }) {
  const [result, setResult] = useState<Suggestion | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const analyse = async () => {
    setBusy(true); setError('');
    const r = await call<Suggestion>({ action: 'ai_suggest', id: threadId });
    setBusy(false);
    if (r.error) setError(r.error); else setResult(r);
  };

  if (!result) {
    return (
      <div>
        <button type="button" onClick={() => void analyse()} disabled={busy} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-900 shadow-sm hover:bg-slate-50 disabled:opacity-60">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}{busy ? "L'IA lit le mail…" : "Lire avec l'IA et suggérer des réponses"}
        </button>
        {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
      </div>
    );
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
      <header className="flex flex-wrap items-center gap-2">
        <Sparkles className="h-4 w-4 text-slate-900" />
        <h3 className="flex-1 text-sm font-semibold text-slate-900">Assistant</h3>
        <ReadAloud text={`${result.summary} ${result.advice}`} />
        <button type="button" onClick={() => void analyse()} disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm text-slate-600 hover:bg-slate-200"><RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />Autres propositions</button>
      </header>
      <p className="mt-2 text-sm leading-relaxed text-slate-700" dir="auto">{result.summary}</p>
      <p className="mt-1.5 text-sm text-slate-500" dir="auto">{!result.needsReply && <strong className="font-semibold text-slate-700">Réponse a priori inutile. </strong>}{result.advice}</p>
      <div className="mt-3 grid gap-2 lg:grid-cols-3">
        {result.variants.map((variant, index) => (
          <button key={index} type="button" onClick={() => onUse(variant.text)} className="flex flex-col rounded-xl border border-slate-200 bg-white p-3 text-left transition-colors hover:border-slate-900">
            <span className="text-sm font-semibold text-slate-900">{variant.label}</span>
            <span className="mt-1 line-clamp-5 whitespace-pre-wrap text-xs leading-relaxed text-slate-500" dir="auto">{variant.text}</span>
            <span className="mt-2 text-xs font-medium text-blue-600">Utiliser cette réponse</span>
          </button>
        ))}
      </div>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
      <p className="mt-2 text-[11px] text-slate-400">Généré par {result.model}. Relisez avant d'envoyer.</p>
    </section>
  );
}
