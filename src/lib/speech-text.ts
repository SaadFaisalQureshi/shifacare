/** Pure (DOM-free) text helpers that make spoken output sound less robotic. */

export type SpeechStyle = "en" | "roman" | "ur";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function isUrduScript(text: string): boolean {
  return /[؀-ۿ]/.test(text);
}

function spokenTime(h: number, m: number, style: SpeechStyle): string {
  const mm = m ? `:${String(m).padStart(2, "0")}` : "";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  if (style === "en") return `${h12}${mm} ${h >= 12 ? "PM" : "AM"}`;
  if (style === "ur") return `${h12}${mm} بجے`;
  const part = h < 12 ? "subah" : h < 17 ? "dopahar" : h < 20 ? "shaam" : "raat";
  return `${part} ${h12}${mm} baje`;
}

/** Strips emoji/markdown/URLs and expands times, ISO dates and abbreviations. */
export function normalizeForSpeech(input: string, style: SpeechStyle = "en"): string {
  let t = input
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/\bwww\.\S+/g, " ")
    .replace(/[`*_#>~|]+/g, " ")
    .replace(/^\s*[-•·▪●]\s+/gm, "")
    .replace(/\p{Extended_Pictographic}|[️‍]/gu, " ");
  t = t.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (all, _y, mo, d) => {
    const mi = Number(mo) - 1;
    return mi >= 0 && mi < 12 ? `${Number(d)} ${MONTHS[mi]}` : all;
  });
  t = t.replace(/\b([01]?\d|2[0-3]):([0-5]\d)\b(?:\s*(AM|PM|am|pm))?/g, (all, h, m, ap) => (ap ? all : spokenTime(Number(h), Number(m), style)));
  t = t.replace(/\bDr\.?(?=\s)/g, style === "en" ? "Doctor" : "Doctor").replace(/\bMr\./g, "Mister").replace(/\bMrs\./g, "Missus").replace(/\bNo\.\s?(?=\d)/g, "number ");
  return t.replace(/\s+/g, " ").replace(/\s+([,.!?۔؟])/g, "$1").trim();
}

/** Splits into sentences, then long sentences at commas, so each utterance sounds natural. */
export function splitClauses(text: string, maxLen = 140): string[] {
  const sentences = text.match(/[^.!?۔؟\n]+[.!?۔؟]*/g) ?? [text];
  const out: string[] = [];
  for (const s of sentences.map((x) => x.trim()).filter((x) => /[\p{L}\p{N}]/u.test(x))) {
    if (s.length <= maxLen) {
      out.push(s);
      continue;
    }
    let cur = "";
    for (const part of s.split(/(?<=[,;،:])\s+/)) {
      if (cur && (cur + " " + part).length > maxLen) {
        out.push(cur);
        cur = part;
      } else cur = cur ? `${cur} ${part}` : part;
    }
    if (cur) out.push(cur);
  }
  return out;
}

const GOOD_NAMES: [RegExp, number][] = [
  [/natural/i, 60],
  [/online/i, 30],
  [/neural/i, 50],
  [/premium|enhanced/i, 40],
  [/google/i, 35],
  [/siri/i, 30],
  [/uzma|asad|gul|salman|aria|jenny|ava|andrew|neerja|prabhat|samantha|libby|sonia|ryan/i, 25],
];
const BAD_NAMES = /espeak|desktop|zira|david|mark\b|hazel|compact|festival/i;

/** Higher is better. Pure so it can be unit tested. */
export function scoreVoiceName(name: string, localService = false): number {
  let s = 0;
  for (const [re, w] of GOOD_NAMES) if (re.test(name)) s += w;
  if (BAD_NAMES.test(name)) s -= 80;
  if (localService && s <= 0) s -= 5;
  return s;
}

/** Natural (neural/cloud-quality) voices can use calmer defaults; local ones need slower, brighter delivery. */
export function isNaturalName(name: string): boolean {
  return scoreVoiceName(name) >= 40;
}
