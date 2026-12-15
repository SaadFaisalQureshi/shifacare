"use client";

import type { UIMessage } from "ai";
import { Mic, Volume2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { speakReply, stopSpeaking, unlockAudio } from "@/lib/voice";

/**
 * Hands-free voice booking for patients (free, browser-only):
 *  1. Tap the mic and speak ("Kal Dr. Nadia ke saath appointment book kardo" / "Cancel my appointment").
 *  2. The transcript is sent to the assistant like a typed message (same guards and tools).
 *  3. The reply — including the confirmation card summary — is read aloud, then the mic reopens.
 *  4. Saying "haan" / "yes" confirms the pending change and "nahi" / "no" declines it (server-side
 *     yes/no guard), so a booking or cancellation always needs the patient's explicit confirmation.
 * Uses the Web Speech API (SpeechRecognition): Chrome, Edge, Safari. Hidden where unsupported.
 */

// Minimal typings: SpeechRecognition is not in TypeScript's DOM lib.
interface RecAlternative {
  transcript: string;
}
interface RecResult {
  isFinal: boolean;
  0: RecAlternative;
}
interface RecEvent {
  resultIndex: number;
  results: { length: number; [i: number]: RecResult };
}
interface Recognizer {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: RecEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}
type RecognizerCtor = new () => Recognizer;

function recognizerCtor(): RecognizerCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognizerCtor; webkitSpeechRecognition?: RecognizerCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const LANGS = [
  { value: "ur-PK", label: "اردو" },
  { value: "en-IN", label: "English" },
] as const;
type Lang = (typeof LANGS)[number]["value"];
const LANG_KEY = "sc.voice.input";

interface PartLike {
  type: string;
  text?: string;
  state?: string;
  output?: { ok?: boolean; card?: { summary?: string }; message?: string };
}

/** Text to read aloud for an assistant message: its text parts plus any confirmation-card prompt. */
export function spokenReply(m: UIMessage, urdu: boolean): string {
  const out: string[] = [];
  let hasCard = false;
  for (const part of m.parts as unknown as PartLike[]) {
    if (part.type === "text" && part.text) out.push(part.text);
    if (part.type === "tool-propose_change" && part.state === "output-available") {
      if (part.output?.ok && part.output.card?.summary) {
        out.push(part.output.card.summary);
        hasCard = true;
      } else if (part.output?.message) out.push(part.output.message);
    }
  }
  if (hasCard) out.push(urdu ? "Confirm karne ke liye haan bolein, ya nahi bolein." : "Say yes to confirm, or no to cancel.");
  return out.join(" ");
}

export function VoiceControl({
  messages,
  busy,
  onTranscript,
  onInterim,
}: {
  messages: UIMessage[];
  busy: boolean;
  onTranscript: (text: string) => void;
  onInterim: (text: string) => void;
}) {
  const [supported] = useState(() => recognizerCtor() !== null);
  const [lang, setLang] = useState<Lang>(() =>
    typeof window !== "undefined" && window.localStorage.getItem(LANG_KEY) === "en-IN" ? "en-IN" : "ur-PK",
  );
  const [handsFree, setHandsFree] = useState(false);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const rec = useRef<Recognizer | null>(null);
  const handsFreeRef = useRef(false);
  const spokenIds = useRef<Set<string> | null>(null);
  const sentByVoice = useRef(false);

  // Remember which assistant messages already existed so old history is never read aloud.
  useEffect(() => {
    if (spokenIds.current === null && messages.length) spokenIds.current = new Set(messages.map((m) => m.id));
  }, [messages]);

  const listen = useCallback(() => {
    const Ctor = recognizerCtor();
    if (!Ctor || rec.current) return;
    stopSpeaking();
    const r = new Ctor();
    r.lang = lang;
    r.interimResults = true;
    r.continuous = false;
    r.maxAlternatives = 1;
    let finalText = "";
    r.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) finalText += res[0].transcript;
        else interim += res[0].transcript;
      }
      onInterim((finalText + interim).trim());
    };
    r.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        setHint("Microphone is blocked. Allow it from the browser's address bar.");
        handsFreeRef.current = false;
        setHandsFree(false);
      } else if (e.error === "no-speech") setHint("I didn't hear anything. Tap the mic and try again.");
      else if (e.error !== "aborted") setHint("Voice input stopped. Tap the mic to try again.");
    };
    r.onend = () => {
      rec.current = null;
      setListening(false);
      const text = finalText.trim();
      if (text) {
        setHint(null);
        sentByVoice.current = true;
        onTranscript(text);
      } else {
        onInterim("");
        // Nothing heard: leave voice mode so the mic doesn't stay hot.
        handsFreeRef.current = false;
        setHandsFree(false);
      }
    };
    rec.current = r;
    setHint(null);
    setListening(true);
    try {
      r.start();
    } catch {
      rec.current = null;
      setListening(false);
    }
  }, [lang, onInterim, onTranscript]);

  const stopAll = useCallback(() => {
    handsFreeRef.current = false;
    setHandsFree(false);
    rec.current?.abort();
    rec.current = null;
    setListening(false);
    stopSpeaking();
    setSpeaking(false);
  }, []);

  // When an assistant reply to a voice turn finishes, read it aloud, then reopen the mic.
  useEffect(() => {
    if (busy || !handsFreeRef.current || !sentByVoice.current) return;
    const last = messages[messages.length - 1];
    if (!last || last.role !== "assistant") return;
    const seen = (spokenIds.current ??= new Set());
    if (seen.has(last.id)) return;
    seen.add(last.id);
    sentByVoice.current = false;
    const text = spokenReply(last, lang === "ur-PK");
    let cancelled = false;
    const run = async () => {
      setSpeaking(true);
      await speakReply(text);
      if (cancelled) return;
      setSpeaking(false);
      if (handsFreeRef.current) listen();
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [messages, busy, lang, listen]);

  useEffect(() => () => rec.current?.abort(), []);

  if (!supported) return null;

  function toggle() {
    unlockAudio();
    if (handsFree || listening || speaking) {
      stopAll();
      return;
    }
    handsFreeRef.current = true;
    setHandsFree(true);
    listen();
  }

  function changeLang(l: Lang) {
    setLang(l);
    window.localStorage.setItem(LANG_KEY, l);
  }

  const label = listening ? "Listening… tap to stop" : speaking ? "Speaking… tap to stop" : handsFree ? "Voice mode on, tap to stop" : "Speak your request";

  return (
    <div className="flex items-center gap-2">
      <select
        aria-label="Voice input language"
        value={lang}
        onChange={(e) => changeLang(e.target.value as Lang)}
        disabled={listening}
        className="h-10 rounded-full border border-border bg-background px-2 text-sm"
      >
        {LANGS.map((l) => (
          <option key={l.value} value={l.value}>
            {l.label}
          </option>
        ))}
      </select>
      <button
        type="button"
        onClick={toggle}
        disabled={busy && !handsFree}
        aria-pressed={handsFree}
        aria-label={label}
        title={label}
        className={`relative inline-flex size-11 shrink-0 items-center justify-center rounded-full border transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50 ${
          listening
            ? "border-red-500 bg-red-500 text-white"
            : handsFree
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border bg-card text-foreground hover:bg-muted"
        }`}
      >
        {listening && <span className="absolute inset-0 animate-ping rounded-full bg-red-500/40" aria-hidden />}
        {speaking ? (
          <Volume2 className="relative size-5" aria-hidden />
        ) : (
          <Mic className="relative size-5" aria-hidden />
        )}
      </button>
      <span className="sr-only" role="status" aria-live="polite">
        {listening ? "Listening" : speaking ? "Speaking" : ""}
      </span>
      {hint && <span className="max-w-48 text-xs text-muted-foreground">{hint}</span>}
    </div>
  );
}
