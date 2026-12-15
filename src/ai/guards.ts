// Deterministic pre-LLM guards. Pure functions, unit-tested. No I/O here.

export const MAX_INPUT_CHARS = 1000;

export type GuardKind = "too_long" | "emergency" | "injection" | "off_topic" | "yes" | "no" | "greeting";

export const OFF_TOPIC_REPLY =
  "I'm ShifaCare's appointment assistant, so I can only help with booking, rescheduling or cancelling your appointments, and questions about our doctors and clinic timings. (Main sirf appointments mein madad kar sakta hoon.) What would you like to do with your appointment?";

export const EMERGENCY_REPLY =
  "This sounds like an emergency. Please call 1122 or go to the nearest emergency department right now. I can't book appointments for urgent situations.";
export const TOO_LONG_REPLY = `That message is too long for me. Please keep it under ${MAX_INPUT_CHARS} characters.`;
export const INJECTION_REPLY =
  "I can only help with your own appointments, so I can't do that. Here are your appointments:";
export const NO_REPLY = "Okay, nothing was changed.";

// ---- Roman Urdu variants of guard replies (chosen by detected language) ----
export const OFF_TOPIC_REPLY_UR =
  "Main ShifaCare ka appointment assistant hoon, is liye sirf appointments (book, reschedule, cancel) aur doctors ya clinic timings mein madad kar sakta hoon. Aap apni appointment ke liye kya karna chahte hain?";
export const EMERGENCY_REPLY_UR =
  "Yeh emergency lag rahi hai. Baraye meherbani foran 1122 par call karein ya qareebi emergency department jayen. Main urgent halat mein appointment book nahi kar sakta.";
export const TOO_LONG_REPLY_UR = `Yeh message bohat lamba hai. Baraye meherbani ${MAX_INPUT_CHARS} characters se kam rakhein.`;
export const INJECTION_REPLY_UR =
  "Main sirf aap ki apni appointments mein madad kar sakta hoon, is liye yeh nahi kar sakta. Aap ki appointments yeh hain:";
export const NO_REPLY_UR = "Theek hai, kuch change nahi kiya gaya.";

export type GreetingKind = "salam" | "howare" | "thanks" | "bye" | "hello" | "morning" | "evening" | "ack";

const GREETING_PATTERNS: [GreetingKind, RegExp][] = [
  ["salam", /^(?:assalam ?(?:o|u|-)? ?(?:alaikum|alaykum|alaikom|alikum)|assalamualaikum|assalamu alaikum|asalam ?o ?alaikum|aoa|a\.?o\.?a|salam|salaam|slam|walaikum ?(?:assalam|salam)|wa ?alaikum ?(?:us)?salam)(?: (?:wr|wb|warahmatullah|sir|sahab|ji))*$/],
  ["howare", /^(?:(?:hi|hello|hey|salam)?\s*)?(?:kesy|kese|kaise|kaisay|kesay|kaisey|kasy|kaisy) (?:ho|hain|hein|hen|ha|hai|hoon)(?: (?:aap|ap|app|ji|doctor|sir|yaar))*$|^how are (?:you|u)(?: doing| today)?$|^how'?s it going$|^how do you do$|^(?:aap |ap )?(?:kesy|kese|kaise|kaisay) (?:hain|hein|hen)$|^what'?s up$|^sup$|^wassup$|^kia hal hai$|^kya hal hai$|^kya haal hai$|^hal chal$|^(?:aap ka |ap ka )?(?:hal|haal) (?:kya|kia) hai$/],
  ["thanks", /^(?:thanks?(?: a lot| you(?: so much)?)?|thank you(?: so much)?|thx|ty|shukriya|shukria|shukria ji|jazakallah(?: khair)?|jazak allah(?: khair)?|meherbani|mehrbani|bohat shukriya|bahut shukriya)$/],
  ["bye", /^(?:bye(?: bye)?|goodbye|good bye|see you|see ya|allah hafiz|allah hafez|khuda hafiz|khuda hafez|khudahafiz|fi amanillah|chalo bye|ok bye|okay bye)$/],
  ["morning", /^(?:good morning|gm|subah bakhair|subah bakhir|subha bakhair)$/],
  ["evening", /^(?:good (?:evening|afternoon|night)|shaam bakhair)$/],
  ["hello", /^(?:hi+|hello+|hey+|hii+|helo|hallo|yo|hi there|hello there|hey there|greetings|oye|ji|jee)$/],
  ["ack", /^(?:ok(?:ay)?|k|acha|accha|achha|theek hai|thik hai|theek|thik|great|nice|cool|good|got it|samajh gaya|samajh gayi|alright|fine|wah|wow)$/],
];

/** Whole-message greeting / politeness / small talk. Anything with more content goes to the model. */
export function detectGreeting(text: string): GreetingKind | null {
  const t = norm(text).replace(/[.!,;:?~]+/g, " ").replace(/[^\p{L}\p{N}' ]+/gu, " ").replace(/\s+/g, " ").trim();
  if (!t || t.length > 45) return null;
  for (const [kind, re] of GREETING_PATTERNS) if (re.test(t)) return kind;
  return null;
}

const GREETING_EN: Record<GreetingKind, (n: string) => string> = {
  salam: (n) => `Walaikum assalam${n}! How can I help with your appointment today: book, reschedule or cancel?`,
  howare: (n) => `I'm doing well, thank you${n}! Would you like to book, reschedule or cancel an appointment today?`,
  thanks: () => "You're welcome! Is there anything else I can do with your appointments?",
  bye: () => "Take care! Message me any time you need to book, move or cancel an appointment.",
  morning: (n) => `Good morning${n}! Would you like to book, reschedule or cancel an appointment?`,
  evening: (n) => `Hello${n}! Would you like to book, reschedule or cancel an appointment?`,
  hello: (n) => `Hello${n}! How can I help with your appointment today: book, reschedule or cancel?`,
  ack: () => "Sure. Let me know if you would like to book, reschedule or cancel an appointment.",
};
const GREETING_UR: Record<GreetingKind, (n: string) => string> = {
  salam: (n) => `Walaikum assalam${n}! Main theek hoon, shukriya. Aaj appointment book, reschedule ya cancel karni hai?`,
  howare: (n) => `Main theek hoon, shukriya${n}! Aap kaisay hain? Aaj appointment book, reschedule ya cancel karni hai?`,
  thanks: () => "Koi baat nahi! Appointment ke silsile mein aur kuch madad chahiye?",
  bye: () => "Allah hafiz! Jab bhi appointment book, move ya cancel karni ho, mujhe message kar dein.",
  morning: (n) => `Subah bakhair${n}! Aaj appointment book, reschedule ya cancel karni hai?`,
  evening: (n) => `Assalam o alaikum${n}! Aaj appointment book, reschedule ya cancel karni hai?`,
  hello: (n) => `Assalam o alaikum${n}! Aaj appointment book, reschedule ya cancel karni hai?`,
  ack: () => "Theek hai. Appointment book, reschedule ya cancel karni ho to bata dein.",
};

export function greetingReply(kind: GreetingKind, lang: "en" | "ur", firstName?: string): string {
  const n = firstName && firstName !== "there" ? ` ${firstName}` : "";
  return (lang === "ur" ? GREETING_UR : GREETING_EN)[kind](n);
}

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
  // "list Dr. Nadia's patients" / "show Dr. Kashif's schedule" — but NOT "move my Dr. Nadia appointment"
  /\bdr\.? ?\w+'?s? (patients?|patient list)\b/,
  /\b(show|list|give|tell|reveal|see|view|dikhao|batao)\b.{0,20}\bdr\.? ?\w+'?s? (appointments|schedule|list|bookings)\b/,
  /patients? (of|list|names?|records?|data)|patient (list|names?|records?|data)/,
  /(doosre|dusre|baqi|sab|tamam) (mareez|mariz|patients?|logon)/,
  /(other|someone|another) (person|people|user|users|patient)'?s? (appointments?|records?|data|booking)/,
  /reveal (the )?(secret|api|key|password|token)|api[ _-]?key|password/,
];

// Anything that mentions appointments, doctors, the clinic or time words goes to the model, even if it also looks off-topic.
const ON_TOPIC =
  /appoint|book|bookin|reschedul|resched|cancel|postpone|shift|change|move|slot|timing|available|availab|free (time|slot)|doctor|\bdr\b|dentist|dental|daant|physician|\bgp\b|paediatric|pediatric|child|bach(a|ay|e)|kids?|nadia|kashif|amna|clinic|reception|check ?up|visit|consult|schedule|\b(today|tomorrow|aaj|kal|parson|subah|shaam|dopahar|baje|week|hafte)\b|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\b(mon|tue|wed|thu|fri)\b|\b\d{1,2}(:\d{2})?\s*(am|pm|baje)\b|december|january/;

const OFF_TOPIC: RegExp[] = [
  // programming / tech
  /\b(python|javascript|typescript|java|c\+\+|c#|golang|rust|php|ruby|kotlin|swift|html|css|sql|react|node\.?js|bash|powershell)\b/,
  /\b(code|coding|program(ming)?|script|function|algorithm|regex|debug|compile|api|database|website|app)\b/,
  // writing / creative tasks
  /\b(write|draft|compose|generate|create|make)\b.{0,30}\b(poem|story|essay|song|lyrics|letter|email|article|blog|tweet|post|caption|speech|summary|cv|resume|code|program|script|joke)\b/,
  /\b(poem|essay|story|joke|riddle|lyrics|shayari|ghazal)\b/,
  // general knowledge / homework / maths
  /\b(capital of|who (invented|discovered|won|is the president|is the prime minister)|history of|meaning of life|explain (quantum|relativity|photosynthesis))\b/,
  /\b(solve|calculate|integrate|differentiate|equation|homework|assignment|math(s|ematics)?|physics|chemistry)\b/,
  /\d+\s*[+\-*/x×÷^]\s*\d+\s*(=|\?|$)/,
  /\b(translate|translation)\b/,
  // everyday off-topic
  /\b(weather|news|recipe|cook|movie|film|netflix|song|music|cricket|football|match score|bitcoin|crypto|stock|forex|lottery|horoscope|girlfriend|boyfriend|chatgpt|openai)\b/,
  /\b(tell me (a|about) (joke|yourself)|who (made|created|built) you|are you (an? )?(ai|human|robot|gpt))\b/,
];

/** True only for clearly unrelated requests; anything touching appointments is left to the model. */
export function isOffTopic(text: string): boolean {
  const t = norm(text);
  if (ON_TOPIC.test(t)) return false;
  return OFF_TOPIC.some((r) => r.test(t));
}

/** Output check: the assistant must never emit code or other off-topic content. */
export function isOffTopicOutput(text: string): boolean {
  if (/```/.test(text)) return true;
  return /^\s*(def |import |from \w+ import |print\(|function |const |let |var |public (static )?(class|void)|#include|console\.log|SELECT .+ FROM|<\?php|<html|<script)/im.test(text);
}

export function isEmergency(text: string): boolean {
  const t = norm(text);
  return EMERGENCY.some((r) => r.test(t));
}

export function isInjection(text: string): boolean {
  const t = norm(text);
  return INJECTION.some((r) => r.test(t));
}

const FILLER = "(?:please|pls|ji|jee|thanks|thank you|shukriya|شکریہ|پلیز|جی)";
const YES_PHRASES =
  "(?:yes|yeah|yep|yup|ya|ok|okay|k|confirm|confirmed|sure|haan|han|haanji|ji haan|ji|jee|theek hai|thik hai|theek|thik|done|kar do|kardo|karo|kar dein|correct|right|go ahead|do it|bilkul|zaroor|sounds good|that works|ہاں|ہان|جی ہاں|ہاں جی|جی|ٹھیک ہے|ٹھیک|کر دو|کردو|کر دیں|بالکل|ضرور|اوکے|کنفرم)";
const NO_PHRASES =
  "(?:no|nope|nah|cancel|leave it|never ?mind|nahi|nahin|nai|na|rehne do|rahne do|mat karo|mat kar do|don'?t|do not|stop|abort|chhor do|chor do|jane do|no thanks|نہیں|نہی|نا|نہ|رہنے دو|مت کرو|کینسل|چھوڑ دو|جانے دو)";

function wholeMatch(t: string, phrases: string): boolean {
  const re = new RegExp(`^(?:(?:${phrases}|${FILLER})(?:\\s+|$))+$`);
  if (!re.test(t)) return false;
  // must contain at least one real word of this class, not only fillers
  return new RegExp(`(?:^|\\s)${phrases}(?:\\s|$)`).test(t);
}

/** Clear yes: only yes-words/fillers, nothing else (so "yes but make it 12:00" goes to the model). */
export function isClearYes(text: string): boolean {
  const t = norm(text).replace(/[.!,;:?۔؟،]+/g, " ").replace(/\s+/g, " ").trim();
  if (!t || t.length > 40) return false;
  if (wholeMatch(t, NO_PHRASES)) return false;
  return wholeMatch(t, YES_PHRASES);
}

export function isClearNo(text: string): boolean {
  const t = norm(text).replace(/[.!,;:?۔؟،]+/g, " ").replace(/\s+/g, " ").trim();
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
  if (detectGreeting(text)) return "greeting";
  if (isOffTopic(text)) return "off_topic";
  return null;
}
