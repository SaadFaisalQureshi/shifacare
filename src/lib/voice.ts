"use client";
/**
 * Free, key-less voice + sound for the browser:
 *  - Speech: Web Speech API (speechSynthesis). Urdu script with an Urdu voice when the device has one
 *    (Android Chrome, Edge "Microsoft Uzma/Asad"); otherwise Roman Urdu read by an English (India) voice.
 *  - Chime: a short WhatsApp-style two-note "ting" synthesised with the Web Audio API (no audio file).
 * Browsers only allow audio after a user gesture; call unlockAudio() from a click (done automatically
 * on the first pointer/key press once this module is loaded).
 */
import type { Announcement } from "./announce-text";
import { isNaturalName, isUrduScript, normalizeForSpeech, scoreVoiceName, splitClauses, type SpeechStyle } from "./speech-text";

export type VoiceMode = "off" | "en" | "ur" | "both";
const MODE_KEY = "sc.voice.mode";
const SOUND_KEY = "sc.sound.on";

export function getVoiceMode(): VoiceMode {
  if (typeof window === "undefined") return "both";
  const v = window.localStorage.getItem(MODE_KEY);
  return v === "off" || v === "en" || v === "ur" || v === "both" ? v : "both";
}
export function setVoiceMode(m: VoiceMode) {
  window.localStorage.setItem(MODE_KEY, m);
}
export function getSoundOn(): boolean {
  if (typeof window === "undefined") return true;
  return window.localStorage.getItem(SOUND_KEY) !== "0";
}
export function setSoundOn(on: boolean) {
  window.localStorage.setItem(SOUND_KEY, on ? "1" : "0");
}

// ---------------- chime ----------------
let ctx: AudioContext | null = null;
function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx ??= new AC();
  return ctx;
}

export function unlockAudio() {
  const c = audio();
  if (c && c.state === "suspended") void c.resume();
  // Some browsers need one (silent) utterance inside a gesture before async speech works.
  if (typeof window !== "undefined" && "speechSynthesis" in window && !window.speechSynthesis.speaking) {
    const u = new SpeechSynthesisUtterance("");
    u.volume = 0;
    window.speechSynthesis.speak(u);
  }
}

if (typeof window !== "undefined") {
  const once = () => {
    unlockAudio();
    window.removeEventListener("pointerdown", once);
    window.removeEventListener("keydown", once);
  };
  window.addEventListener("pointerdown", once);
  window.addEventListener("keydown", once);
}

/** Two short sine notes, like a messenger "ting". kind=error plays a lower, falling pair. */
export function playChime(kind: "message" | "success" | "error" = "message") {
  if (!getSoundOn()) return;
  const c = audio();
  if (!c) return;
  if (c.state === "suspended") void c.resume();
  const notes = kind === "error" ? [520, 390] : kind === "success" ? [660, 990] : [880, 1320];
  const t0 = c.currentTime + 0.01;
  notes.forEach((f, i) => {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = "sine";
    o.frequency.value = f;
    const s = t0 + i * 0.13;
    g.gain.setValueAtTime(0, s);
    g.gain.linearRampToValueAtTime(0.22, s + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, s + 0.32);
    o.connect(g).connect(c.destination);
    o.start(s);
    o.stop(s + 0.35);
  });
}

// ---------------- speech ----------------
export type VoiceKind = "en" | "ur";
const VOICE_KEY = (k: VoiceKind) => `sc.voice.${k}`;
const PAUSE_MS = 180;

function voices(): Promise<SpeechSynthesisVoice[]> {
  const s = window.speechSynthesis;
  const now = s.getVoices();
  if (now.length) return Promise.resolve(now);
  return new Promise((res) => {
    const done = () => res(s.getVoices());
    s.addEventListener("voiceschanged", done, { once: true });
    setTimeout(done, 1500);
  });
}

// Voices arrive asynchronously in Chrome/Edge: invalidate the cached choice when the list changes.
const chosen = new Map<string, SpeechSynthesisVoice | null>();
if (typeof window !== "undefined" && "speechSynthesis" in window) {
  window.speechSynthesis.addEventListener("voiceschanged", () => chosen.clear());
}

const norm = (l: string) => l.toLowerCase().replace("_", "-");

function langBonus(lang: string, kind: VoiceKind, roman: boolean): number {
  const l = norm(lang);
  if (kind === "ur") return l === "ur-pk" ? 6 : 0;
  if (roman) return l === "en-in" ? 30 : l.startsWith("en-gb") ? 6 : l.startsWith("en") ? 3 : 0;
  return l === "en-in" ? 8 : l === "en-gb" ? 6 : l === "en-us" ? 5 : 0;
}

/** Candidate voices for a language, best first. Urdu never falls back to Hindi here (see chooseVoice). */
export function rankVoices(list: SpeechSynthesisVoice[], kind: VoiceKind, roman = false): SpeechSynthesisVoice[] {
  const prefix = kind === "ur" ? "ur" : "en";
  return list
    .filter((v) => norm(v.lang).startsWith(prefix))
    .map((v) => ({ v, s: scoreVoiceName(v.name, v.localService) + langBonus(v.lang, kind, roman) }))
    .sort((a, b) => b.s - a.s)
    .map((x) => x.v);
}

export function getVoiceChoice(kind: VoiceKind): string {
  if (typeof window === "undefined") return "";
  return window.localStorage.getItem(VOICE_KEY(kind)) ?? "";
}
export function setVoiceChoice(kind: VoiceKind, name: string) {
  if (name) window.localStorage.setItem(VOICE_KEY(kind), name);
  else window.localStorage.removeItem(VOICE_KEY(kind));
  chosen.clear();
}

function chooseVoice(list: SpeechSynthesisVoice[], kind: VoiceKind, roman = false): SpeechSynthesisVoice | undefined {
  const saved = getVoiceChoice(kind);
  const key = `${kind}:${roman}:${saved}`;
  if (chosen.has(key)) return chosen.get(key) ?? undefined;
  const ranked = rankVoices(list, kind, roman);
  let v: SpeechSynthesisVoice | undefined = ranked.find((x) => x.name === saved) ?? ranked[0];
  if (!v && kind === "ur" && roman) v = list.find((x) => norm(x.lang).startsWith("hi")); // last resort only
  chosen.set(key, v ?? null);
  return v;
}

/** Ranked voices for the settings picker. */
export async function listVoiceOptions(kind: VoiceKind): Promise<{ name: string; lang: string; natural: boolean }[]> {
  if (!voiceSupported()) return [];
  return rankVoices(await voices(), kind).map((v) => ({ name: v.name, lang: v.lang, natural: isNaturalName(v.name) }));
}

export function voiceSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

/** True when the device has a real Urdu voice (otherwise Roman Urdu is used). */
export async function hasUrduVoice(): Promise<boolean> {
  if (!voiceSupported()) return false;
  return rankVoices(await voices(), "ur").length > 0;
}

let epoch = 0; // bumped on cancel so stale sequences stop

/** Speaks chunks one after another with a short natural pause; resolves when done or cancelled. */
function speakChunks(chunks: string[], voice: SpeechSynthesisVoice | undefined, lang: string): Promise<void> {
  const mine = epoch;
  const natural = voice ? isNaturalName(voice.name) : false;
  return new Promise<void>((resolve) => {
    let i = 0;
    let finished = false;
    const finish = () => {
      if (!finished) {
        finished = true;
        resolve();
      }
    };
    const next = () => {
      if (mine !== epoch || i >= chunks.length) return finish();
      const u = new SpeechSynthesisUtterance(chunks[i++]);
      if (voice) u.voice = voice;
      u.lang = voice?.lang ?? lang;
      u.rate = natural ? 0.97 : 0.9;
      u.pitch = natural ? 1 : 1.05;
      const advance = () => setTimeout(next, PAUSE_MS);
      u.onend = advance;
      u.onerror = advance;
      window.speechSynthesis.speak(u);
    };
    next();
    // Safety net: never hang if the engine drops an utterance.
    setTimeout(finish, 4000 + chunks.join(" ").length * 110 + chunks.length * PAUSE_MS);
  });
}

async function sayText(text: string, kind: VoiceKind, style: SpeechStyle, list: SpeechSynthesisVoice[]) {
  const clean = normalizeForSpeech(text, style);
  if (!clean) return;
  const roman = style === "roman";
  const voice = chooseVoice(list, kind, roman);
  await speakChunks(splitClauses(clean), voice, kind === "ur" && !roman ? "ur-PK" : roman ? "en-IN" : "en-US");
}

function cancelAll() {
  epoch += 1;
  window.speechSynthesis.cancel();
}

/** Speaks an announcement in the user's chosen language(s). Safe to call anywhere; no-ops on the server. */
export async function speak(a: Announcement, mode: VoiceMode = getVoiceMode()) {
  if (mode === "off" || !voiceSupported()) return;
  const list = await voices();
  cancelAll(); // newest event wins; avoids a backlog of stale messages
  if (mode === "en" || mode === "both") await sayText(a.en, "en", "en", list);
  if (mode === "ur" || mode === "both") {
    if (chooseVoice(list, "ur")) await sayText(a.ur, "ur", "ur", list);
    else await sayText(a.roman, "ur", "roman", list);
  }
}

/** Chime + voice in one call (what most callers want). */
export function announce(a: Announcement, kind: "message" | "success" | "error" = "message") {
  playChime(kind);
  // Let the chime finish before speaking.
  setTimeout(() => void speak(a), 450);
}

/**
 * Reads a chat reply aloud and resolves when finished (used by voice conversation mode).
 * Urdu-script text uses an Urdu voice when present; Latin text (English / Roman Urdu) a natural English (India) voice.
 */
export async function speakReply(text: string): Promise<void> {
  if (!voiceSupported() || !text.trim()) return;
  const list = await voices();
  cancelAll();
  if (isUrduScript(text)) {
    if (chooseVoice(list, "ur")) return sayText(text, "ur", "ur", list);
    return sayText(text, "ur", "roman", list); // no Urdu voice: best effort with Hindi/English
  }
  // Latin text: English or Roman Urdu. Prefer an en-IN voice, which reads both reasonably.
  await sayText(text, "en", "roman", list);
}

/** Speaks a short sample with the currently selected voice for that language. */
export async function previewVoice(kind: VoiceKind): Promise<void> {
  if (!voiceSupported()) return;
  const list = await voices();
  cancelAll();
  if (kind === "ur") {
    if (chooseVoice(list, "ur")) await sayText("آپ کی اپائنٹمنٹ شام چار بجے ہے۔ شفا کیئر میں خوش آمدید۔", "ur", "ur", list);
    else await sayText("Aap ki appointment 16:00 baje hai. ShifaCare mein khush aamdeed.", "ur", "roman", list);
  } else await sayText("Hello, your appointment with Dr. Ahmed is at 16:00 on 2026-12-18.", "en", "en", list);
}

export function stopSpeaking() {
  if (voiceSupported()) cancelAll();
}
