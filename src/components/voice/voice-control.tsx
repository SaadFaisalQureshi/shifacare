"use client";

import type { UIMessage } from "ai";
import { Loader2, Mic, Volume2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { speakReply, stopSpeaking, unlockAudio } from "@/lib/voice";

/**
 * Hands-free voice booking for patients (free, browser-only):
 *  1. Tap the mic and speak ("Kal Dr. Nadia ke saath appointment book kardo" / "Cancel my appointment").
 *  2. The transcript is sent to the assistant like a typed message (same guards and tools).
 *  3. The reply — including the confirmation card summary — is read aloud.
 *  4. Siri-like single turn: the session ends after the reply. Only when the reply asks for
 *     confirmation does the mic reopen once; "haan" / "yes" confirms the pending change and "nahi" /
 *     "no" declines it (server-side yes/no guard), then the session ends.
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

/** True when the assistant message holds a successful confirmation card (a pending yes/no). */
export function hasPendingCard(m: UIMessage): boolean {
  return (m.parts as unknown as PartLike[]).some(
    (p) => p.type === "tool-propose_change" && p.state === "output-available" && !!p.output?.ok && !!p.output.card?.summary,
  );
}

type Phase = "idle" | "listening" | "thinking" | "speaking";
const LISTEN_TIMEOUT_MS = 8000;
const THINK_TIMEOUT_MS = 45000;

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
  const [phase, setPhase] = useState<Phase>("idle");
  const [hint, setHint] = useState<string | null>(null);
  const rec = useRef<Recognizer | null>(null);
  const listenTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const thinkTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sessionRef = useRef(0); // bumped whenever a session ends; stale async work compares against it
  const activeRef = useRef(false);
  const followUpUsed = useRef(false);
  const spokenIds = useRef<Set<string> | null>(null);
  const sentByVoice = useRef(false);
  const listenRef = useRef<() => void>(() => {});

  // Remember which assistant messages already existed so old history is never read aloud.
  useEffect(() => {
    if (spokenIds.current === null && messages.length) spokenIds.current = new Set(messages.map((m) => m.id));
  }, [messages]);

  const clearTimers = useCallback(() => {
    if (listenTimer.current) clearTimeout(listenTimer.current);
    if (thinkTimer.current) clearTimeout(thinkTimer.current);
    listenTimer.current = null;
    thinkTimer.current = null;
  }, []);

  const killRec = useCallback(() => {
    const r = rec.current;
    rec.current = null;
    if (r) {
      r.onresult = null;
      r.onerror = null;
      r.onend = null;
      try {
        r.abort();
      } catch {
        /* already stopped */
      }
    }
  }, []);

  /** End the whole voice session: mic off, speech off, back to idle. */
  const endSession = useCallback(
    (message?: string) => {
      sessionRef.current += 1;
      activeRef.current = false;
      followUpUsed.current = false;
      sentByVoice.current = false;
      clearTimers();
      killRec();
      stopSpeaking();
      setPhase("idle");
      setHint(message ?? null);
    },
    [clearTimers, killRec],
  );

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
    let failure: string | null = null;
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
        failure = "Microphone is blocked. Allow it from the browser's address bar.";
      } else if (e.error === "no-speech") failure = "I didn't hear anything. Tap the mic and try again.";
      else if (e.error !== "aborted") failure = "Voice input stopped. Tap the mic to try again.";
    };
    r.onend = () => {
      if (rec.current !== r) return;
      rec.current = null;
      if (listenTimer.current) clearTimeout(listenTimer.current);
      listenTimer.current = null;
      const text = finalText.trim();
      if (text && !failure) {
        setHint(null);
        sentByVoice.current = true;
        setPhase("thinking");
        const session = sessionRef.current;
        thinkTimer.current = setTimeout(() => {
          if (sessionRef.current === session) endSession("No reply received. Tap the mic to try again.");
        }, THINK_TIMEOUT_MS);
        onTranscript(text);
      } else {
        onInterim("");
        endSession(failure ?? "I didn't catch that. Tap the mic and try again.");
      }
    };
    rec.current = r;
    setHint(null);
    setPhase("listening");
    try {
      r.start();
      // Safety: never keep the mic open indefinitely.
      listenTimer.current = setTimeout(() => {
        try {
          r.stop();
        } catch {
          /* ignore */
        }
      }, LISTEN_TIMEOUT_MS);
    } catch {
      endSession("Voice input could not start. Tap the mic to try again.");
    }
  }, [lang, onInterim, onTranscript, endSession]);

  useEffect(() => {
    listenRef.current = listen;
  }, [listen]);

  // When the assistant reply to a voice turn finishes, read it aloud; reopen the mic only for a yes/no.
  useEffect(() => {
    if (busy || !activeRef.current || !sentByVoice.current) return;
    const last = messages[messages.length - 1];
    if (!last || last.role !== "assistant") return;
    const seen = (spokenIds.current ??= new Set());
    if (seen.has(last.id)) return;
    seen.add(last.id);
    sentByVoice.current = false;
    if (thinkTimer.current) clearTimeout(thinkTimer.current);
    thinkTimer.current = null;
    const text = spokenReply(last, lang === "ur-PK");
    const pending = hasPendingCard(last);
    const session = sessionRef.current;
    void (async () => {
      setPhase("speaking");
      await speakReply(text);
      if (sessionRef.current !== session || !activeRef.current) return;
      if (pending && !followUpUsed.current) {
        followUpUsed.current = true;
        listenRef.current();
      } else endSession();
    })();
  }, [messages, busy, lang, endSession]);

  useEffect(
    () => () => {
      sessionRef.current += 1;
      if (listenTimer.current) clearTimeout(listenTimer.current);
      if (thinkTimer.current) clearTimeout(thinkTimer.current);
      killRec();
      stopSpeaking();
    },
    [killRec],
  );

  if (!supported) return null;

  function toggle() {
    unlockAudio();
    if (phase !== "idle") {
      endSession();
      onInterim("");
      return;
    }
    sessionRef.current += 1;
    activeRef.current = true;
    followUpUsed.current = false;
    sentByVoice.current = false;
    listen();
  }

  function changeLang(l: Lang) {
    setLang(l);
    window.localStorage.setItem(LANG_KEY, l);
  }

  const pill = { idle: "", listening: "Listening…", thinking: "Thinking…", speaking: "Speaking… tap to stop" }[phase];
  const label = { idle: "Tap to speak", listening: "Listening, tap to stop", thinking: "Thinking, tap to cancel", speaking: "Speaking, tap to stop" }[phase];

  return (
    <div className="voice-control flex items-center gap-2" data-phase={phase}>
      <select
        aria-label="Voice input language"
        value={lang}
        onChange={(e) => changeLang(e.target.value as Lang)}
        disabled={phase !== "idle"}
        className="voice-lang h-11 rounded-full border border-border bg-background px-3 text-sm"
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
        disabled={busy && phase === "idle"}
        aria-pressed={phase !== "idle"}
        aria-label={label}
        title={label}
        data-state={phase}
        className="voice-btn relative inline-flex size-11 shrink-0 items-center justify-center rounded-full border transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
      >
        {phase === "listening" && <span className="voice-ring absolute inset-0 rounded-full" aria-hidden />}
        {phase === "thinking" ? (
          <Loader2 className="relative size-5 animate-spin motion-reduce:animate-none" aria-hidden />
        ) : phase === "speaking" ? (
          <Volume2 className="relative size-5" aria-hidden />
        ) : (
          <Mic className="relative size-5" aria-hidden />
        )}
      </button>
      {phase !== "idle" && (
        <span className="voice-pill" data-state={phase} aria-hidden>
          {phase === "speaking" && (
            <span className="voice-eq" aria-hidden>
              <i />
              <i />
              <i />
            </span>
          )}
          {pill}
        </span>
      )}
      <span className="sr-only" role="status" aria-live="polite">
        {pill}
      </span>
      {hint && <span className="voice-hint max-w-48 text-xs text-muted-foreground">{hint}</span>}
    </div>
  );
}
