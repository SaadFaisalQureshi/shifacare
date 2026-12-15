// Tiny language heuristic: Roman Urdu / Urdu script vs English. Pure, no I/O.

export type Lang = "en" | "ur";

const URDU_SCRIPT = /[؀-ۿ]/;

// Words that are (almost) never plain English. Strong = one hit is enough.
const STRONG = new Set([
  "aap", "apka", "apki", "aapka", "aapki", "mera", "meri", "mere", "mujhe", "mujhay", "hamara", "humara", "chahiye", "chahie", "chahta", "chahti",
  "kya", "kyun", "kyu", "kaise", "kab", "kahan", "karna", "karein", "kardo", "krdo", "karo", "karwana", "kijiye", "kijiyega", "dijiye",
  "baje", "bajay", "subah", "shaam", "sham", "dopahar", "raat", "kal", "parson", "aaj", "agla", "agli", "hafta", "hafte", "sahab", "sahib",
  "nahi", "nahin", "haan", "theek", "thik", "shukriya", "meherbani", "meharbani", "bata", "batao", "dikhao", "bohat", "bahut", "wala", "wali",
  "hoon", "hun", "hain", "tha", "thi", "ka", "ki", "ke", "ko", "se", "paas", "mein", "liye", "lie", "lekin", "magar", "aur", "bhi", "abhi", "jaldi",
  "kesy", "kese", "kesay", "kaisay", "kaisey", "kasy", "kaisy", "salam", "salaam", "assalam", "assalamualaikum", "alaikum", "walaikum", "aoa", "jazakallah", "hafiz", "shukria", "acha", "accha", "achha", "bakhair", "haal", "krni", "karni", "krna", "kro", "krdo", "kijiye",
  "pehle", "pichli", "dafa", "mulaqat", "waqt", "tareekh", "taareekh", "badal", "badalna", "muntakil", "mansookh",
]);
// Words that also occur in English (e.g. "hai"? no, but "do", "me", "to"): need a second hit.
const WEAK = new Set(["hai", "ho", "do", "kar", "karun", "kro", "main", "me", "us", "ab", "to", "na", "ji", "jee", "han", "doctor", "sahab"]);

const EN_FUNCTION = new Set(["the", "and", "is", "my", "i", "you", "please", "to", "of", "for", "with", "on", "at", "can", "would", "want", "need", "book", "cancel", "what", "when", "which"]);

/** True when text is Urdu script or reads as Roman Urdu (Latin script). */
export function detectRomanUrdu(text: string): boolean {
  if (!text) return false;
  if (URDU_SCRIPT.test(text)) return true;
  const words = text
    .toLowerCase()
    .replace(/[^a-z\s']/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return false;
  let strong = 0;
  let weak = 0;
  let english = 0;
  for (const w of words) {
    if (STRONG.has(w)) strong++;
    else if (WEAK.has(w)) weak++;
    if (EN_FUNCTION.has(w)) english++;
  }
  if (strong >= 2) return true;
  if (strong === 1) return english <= 2 || weak >= 1 || words.length <= 4;
  return weak >= 3 && english === 0;
}

export function detectLang(text: string): Lang {
  return detectRomanUrdu(text) ? "ur" : "en";
}
