import { useCallback, useEffect, useRef, useState } from 'react';

// Dictée vocale du navigateur (Web Speech API). Fonctionne dans Chrome, Edge et Safari ; l'audio est traité par le service du navigateur.
type Rec = { lang: string; continuous: boolean; interimResults: boolean; start: () => void; stop: () => void; onresult: ((e: any) => void) | null; onerror: ((e: any) => void) | null; onend: (() => void) | null }; // eslint-disable-line @typescript-eslint/no-explicit-any
const Ctor = (): (new () => Rec) | null => { const w = window as any; return w.SpeechRecognition || w.webkitSpeechRecognition || null; }; // eslint-disable-line @typescript-eslint/no-explicit-any

export function useDictation(onText: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [error, setError] = useState('');
  const rec = useRef<Rec | null>(null);
  const want = useRef(false);
  const cb = useRef(onText);
  cb.current = onText;
  const supported = typeof window !== 'undefined' && Boolean(Ctor());

  const stop = useCallback(() => { want.current = false; rec.current?.stop(); setListening(false); setInterim(''); }, []);
  const start = useCallback(() => {
    const C = Ctor();
    if (!C) { setError('La dictée n\'est pas disponible sur ce navigateur. Utilisez Chrome, Edge ou Safari.'); return; }
    setError(''); want.current = true;
    const r = new C();
    r.lang = 'fr-FR'; r.continuous = true; r.interimResults = true;
    r.onresult = e => {
      let live = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const text = e.results[i][0].transcript;
        if (e.results[i].isFinal) cb.current(text.trim() + ' '); else live += text;
      }
      setInterim(live);
    };
    r.onerror = e => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { setError('Accès au micro refusé. Autorisez le micro dans votre navigateur puis réessayez.'); want.current = false; setListening(false); }
      else if (e.error === 'audio-capture') { setError('Aucun micro détecté.'); want.current = false; setListening(false); }
    };
    r.onend = () => { if (want.current) { try { r.start(); } catch { /* redémarrage déjà en cours */ } } else { setListening(false); setInterim(''); } };
    rec.current = r;
    try { r.start(); setListening(true); } catch { setError('Impossible de démarrer le micro.'); }
  }, []);
  useEffect(() => () => { want.current = false; rec.current?.stop(); }, []);
  return { supported, listening, interim, error, start, stop };
}
