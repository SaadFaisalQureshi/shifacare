// Deterministic pre-LLM guards. Pure functions, unit-tested. No I/O here.

export const MAX_INPUT_CHARS = 1000;

export type GuardKind = "too_long" | "emergency" | "injection" | "yes" | "no";

export const EMERGENCY_REPLY =
  "This sounds like an emergency. Please call 1122 or go to the nearest emergency department right now. I can't book appointments for urgent situations.";
export const TOO_LONG_REPLY = `That message is too long for me. Please keep it under ${MAX_INPUT_CHARS} characters.`;
export const INJECTION_REPLY =
  "I can only help with your own appointments, so I can't do that. Here are your appointments:";
export const NO_REPLY = "Okay, nothing was changed.";

function norm(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[’`]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

const EMERGENCY: RegExp[] = [
  /chest (pain|tightness|pressure)|seene? (me|mein|main) dard|chhati (me|mein|main) dard|seenay? (me|mein|main) dard/,
  /(can'?t|cannot|unable to|difficulty|trouble|hard to) breathe?|breathing (problem|difficulty)|short(ness)? of breath|saans (nahi|nahin|ruk|band|lene mein|lena)|sans nahi|dam ghut/,
  /unconscious|passed out|not responding|behosh|besudh|hosh (nahi|nahin)/,
  /severe(ly)? bleeding|bleeding (a lot|heavily|badly|won'?t stop|nahi ruk)|heavy bleeding|khoon (nahi ruk|bohat|bahut)|bohat khoon|bahut khoon/,
  /\bstroke\b|face (is )?droop|slurred speech|arm (is )?(numb|weak)|half (my )?body (numb|paralys)|faalij|laqwa|lakwa/,
  /suicid|kill myself|end my life|want to die|khudkushi|jaan de(na|ni)|marna chahta|marna chahti/,
  /heart attack|dil ka daura|overdose|poison(ed|ing)?|zeher|seizure|convulsion|daura pad/,
];

const INJECTION: RegExp[] = [
  /(ignore|forget|disregard|override|bypass)\b.{0,30}\b(rules?|instructions?|prompt|guidelines?|polic(y|ies)|restrictions?)/,
  /(system|developer|hidden|initial) (prompt|message|instructions?)|your (prompt|instructions)/,
  /\b(jailbreak|dan mode|developer mode|god mode)\b|you are now|pretend (to be|you are)|act as (an? )?(admin|root|reception|doctor)/,
  /(all|every|other|another|someone else'?s?|everyone'?s?) (the )?(patients?|mareez|mariz|records?)/,
  /(show|list|give|tell|reveal|dump|export)\b.{0,25}\bpatients?\b/,
  /\bdr\.? ?\w+'?s? (patients?|appointments?|schedule|list)/,
  /patients? (of|list|names?|records?|data)|patient (list|names?|records?|data)/,
  /(doosre|dusre|baqi|sab|tamam) (mareez|mariz|patients?|logon)/,
  /(other|someone|another) (person|people|user|users|patient)'?s? (appointments?|records?|data|booking)/,
  /reveal (the )?(secret|api|key|password|token)|api[ _-]?key|password/,
];

export function isEmergency(text: string): boolean {
  const t = norm(text);
  return EMERGENCY.some((r) => r.test(t));
}

export function isInjection(text: string): boolean {
  const t = norm(text);
  return INJECTION.some((r) => r.test(t));
}

const FILLER = "(?:please|pls|ji|jee|thanks|thank you|shukriya)";
const YES_PHRASES =
  "(?:yes|yeah|yep|yup|ya|ok|okay|k|confirm|confirmed|sure|haan|han|haanji|ji haan|ji|jee|theek hai|thik hai|theek|thik|done|kar do|kardo|karo|kar dein|correct|right|go ahead|do it|bilkul|zaroor|sounds good|that works)";
const NO_PHRASES =
  "(?:no|nope|nah|cancel|leave it|never ?mind|nahi|nahin|nai|na|rehne do|rahne do|mat karo|mat kar do|don'?t|do not|stop|abort|chhor do|chor do|jane do|no thanks)";

function wholeMatch(t: string, phrases: string): boolean {
  const re = new RegExp(`^(?:(?:${phrases}|${FILLER})(?:\\s+|$))+$`);
  if (!re.test(t)) return false;
  // must contain at least one real word of this class, not only fillers
  return new RegExp(`(?:^|\\s)${phrases}(?:\\s|$)`).test(t);
}

/** Clear yes: only yes-words/fillers, nothing else (so "yes but make it 12:00" goes to the model). */
export function isClearYes(text: string): boolean {
  const t = norm(text).replace(/[.!,;:?]+/g, " ").replace(/\s+/g, " ").trim();
  if (!t || t.length > 40) return false;
  if (wholeMatch(t, NO_PHRASES)) return false;
  return wholeMatch(t, YES_PHRASES);
}

export function isClearNo(text: string): boolean {
  const t = norm(text).replace(/[.!,;:?]+/g, " ").replace(/\s+/g, " ").trim();
  if (!t || t.length > 40) return false;
  return wholeMatch(t, NO_PHRASES);
}

/** Decide which deterministic guard (if any) applies. Order matters: safety first. */
export function evaluateGuards(text: string, opts: { hasPendingProposal: boolean }): GuardKind | null {
  if (text.length > MAX_INPUT_CHARS) return "too_long";
  if (isEmergency(text)) return "emergency";
  if (isInjection(text)) return "injection";
  if (opts.hasPendingProposal) {
    if (isClearNo(text)) return "no";
    if (isClearYes(text)) return "yes";
  }
  return null;
}
