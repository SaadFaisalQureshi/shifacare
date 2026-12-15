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

function pick(list: SpeechSynthesisVoice[], prefs: string[]): SpeechSynthesisVoice | undefined {
  for (const p of prefs) {
    const v = list.find((x) => x.lang.toLowerCase().replace("_", "-").startsWith(p));
    if (v) return v;
  }
  return undefined;
}

export function voiceSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

/** True when the device has a real Urdu voice (otherwise Roman Urdu is used). */
export async function hasUrduVoice(): Promise<boolean> {
  if (!voiceSupported()) return false;
  return !!pick(await voices(), ["ur"]);
}

function say(text: string, voice: SpeechSynthesisVoice | undefined, lang: string) {
  const u = new SpeechSynthesisUtterance(text);
  if (voice) u.voice = voice;
  u.lang = voice?.lang ?? lang;
  u.rate = 0.95;
  window.speechSynthesis.speak(u);
}

/** Speaks an announcement in the user's chosen language(s). Safe to call anywhere; no-ops on the server. */
export async function speak(a: Announcement, mode: VoiceMode = getVoiceMode()) {
  if (mode === "off" || !voiceSupported()) return;
  const list = await voices();
  const en = pick(list, ["en-in", "en-gb", "en-us", "en"]);
  const ur = pick(list, ["ur"]);
  window.speechSynthesis.cancel(); // newest event wins; avoids a backlog of stale messages
  if (mode === "en" || mode === "both") say(a.en, en, "en-US");
  if (mode === "ur" || mode === "both") {
    if (ur) say(a.ur, ur, "ur-PK");
    else say(a.roman, pick(list, ["en-in", "hi-in"]) ?? en, "en-IN");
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
 * Urdu-script text uses an Urdu voice when present; Latin text (English / Roman Urdu) an English (India) voice.
 * Long text is split into sentences because some browsers cut off long utterances.
 */
export async function speakReply(text: string): Promise<void> {
  if (!voiceSupported()) return;
  const clean = text.replace(/\*\*/g, "").replace(/[#`_>]/g, "").replace(/\s+/g, " ").trim();
  if (!clean) return;
  const list = await voices();
  const urScript = /[؀-ۿ]/.test(clean);
  const voice = urScript ? pick(list, ["ur"]) : pick(list, ["en-in", "en-gb", "en-us", "en"]);
  const chunks = clean.match(/[^.!?۔؟]+[.!?۔؟]*/g) ?? [clean];
  window.speechSynthesis.cancel();
  await new Promise<void>((resolve) => {
    let left = chunks.length;
    const done = () => {
      left -= 1;
      if (left <= 0) resolve();
    };
    for (const c of chunks) {
      const u = new SpeechSynthesisUtterance(c.trim());
      if (voice) u.voice = voice;
      u.lang = voice?.lang ?? (urScript ? "ur-PK" : "en-IN");
      u.rate = 1;
      u.onend = done;
      u.onerror = done;
      window.speechSynthesis.speak(u);
    }
    // Safety net: never hang the conversation if the engine drops an utterance.
    setTimeout(resolve, 4000 + clean.length * 90);
  });
}

export function stopSpeaking() {
  if (voiceSupported()) window.speechSynthesis.cancel();
}
