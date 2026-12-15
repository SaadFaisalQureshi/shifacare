/**
 * Builds short spoken announcements (English, Urdu script, Roman Urdu) for appointment events.
 * Pure and isomorphic: used on the server (stored with notifications) and in the browser (voice).
 */
import { getDoctor } from "./clinic";

export interface Announcement {
  en: string;
  ur: string; // Urdu script, for Urdu (ur-PK) voices
  roman: string; // Roman Urdu, spoken by an English/Indian voice when no Urdu voice exists
}

export type AnnounceKind = "BOOKED" | "RESCHEDULED" | "CANCELLED" | "COMPLETED" | "NO_SHOW" | "FAILED";

export interface AnnounceInput {
  kind: AnnounceKind;
  audience: "patient" | "staff";
  doctorId?: string | null;
  date?: string | null; // YYYY-MM-DD
  time?: string | null; // HH:MM
  patientName?: string | null;
  failCode?: string | null; // for FAILED: SLOT_TAKEN, IN_PAST, CLOSED_DAY, ...
  action?: "BOOK" | "RESCHEDULE" | "CANCEL";
}

const UR_DAYS = ["اتوار", "پیر", "منگل", "بدھ", "جمعرات", "جمعہ", "ہفتہ"];
const UR_MONTHS = ["جنوری", "فروری", "مارچ", "اپریل", "مئی", "جون", "جولائی", "اگست", "ستمبر", "اکتوبر", "نومبر", "دسمبر"];
const RO_DAYS = ["Itwaar", "Peer", "Mangal", "Budh", "Jumeraat", "Juma", "Hafta"];
const EN_DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const EN_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const UR_DOCTOR: Record<string, string> = { nadia: "ڈاکٹر نادیہ رحمان", kashif: "ڈاکٹر کاشف میر", amna: "ڈاکٹر آمنہ فاروق" };

function parts(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return { d, m: m - 1, wd };
}

function hm(time: string) {
  const [h, mm] = time.split(":").map(Number);
  return { h, mm, h12: h % 12 === 0 ? 12 : h % 12 };
}

export function slotEn(date: string, time: string): string {
  const { d, m, wd } = parts(date);
  const { h, mm, h12 } = hm(time);
  return `${EN_DAYS[wd]} ${d} ${EN_MONTHS[m]} at ${h12}${mm ? `:${String(mm).padStart(2, "0")}` : ""} ${h < 12 ? "AM" : "PM"}`;
}

function periodUr(h: number) {
  return h < 12 ? "صبح" : h < 16 ? "دوپہر" : h < 19 ? "شام" : "رات";
}
function periodRo(h: number) {
  return h < 12 ? "subah" : h < 16 ? "dopehar" : h < 19 ? "shaam" : "raat";
}

export function slotUr(date: string, time: string): string {
  const { d, m, wd } = parts(date);
  const { h, mm, h12 } = hm(time);
  let t: string;
  if (mm === 0) t = `${h12} بجے`;
  else if (mm === 30) t = h12 === 1 ? "ڈیڑھ بجے" : h12 === 2 ? "ڈھائی بجے" : `ساڑھے ${h12} بجے`;
  else t = `${h12} بج کر ${mm} منٹ`;
  return `${UR_DAYS[wd]} ${d} ${UR_MONTHS[m]}، ${periodUr(h)} ${t}`;
}

export function slotRoman(date: string, time: string): string {
  const { d, m, wd } = parts(date);
  const { h, mm, h12 } = hm(time);
  let t: string;
  if (mm === 0) t = `${h12} bajay`;
  else if (mm === 30) t = h12 === 1 ? "derh bajay" : h12 === 2 ? "dhaai bajay" : `saarhay ${h12} bajay`;
  else t = `${h12} baj kar ${mm} minute`;
  return `${RO_DAYS[wd]} ${d} ${EN_MONTHS[m]}, ${periodRo(h)} ${t}`;
}

const FAIL_REASON: Record<string, Announcement> = {
  SLOT_TAKEN: { en: "That time is already taken.", ur: "یہ وقت پہلے سے بک ہے۔", roman: "Yeh waqt pehle se book hai." },
  IN_PAST: { en: "That time has already passed.", ur: "یہ وقت گزر چکا ہے۔", roman: "Yeh waqt guzar chuka hai." },
  CLINIC_CLOSED: { en: "The clinic is closed that day.", ur: "اس دن کلینک بند ہے۔", roman: "Us din clinic band hai." },
  DOCTOR_OFF: { en: "The doctor is not available that day.", ur: "اس دن ڈاکٹر دستیاب نہیں۔", roman: "Us din doctor available nahi hain." },
  OUTSIDE_HOURS: { en: "That is outside the doctor's hours.", ur: "یہ ڈاکٹر کے اوقات سے باہر ہے۔", roman: "Yeh doctor ke auqaat se bahar hai." },
};
const FAIL_DEFAULT: Announcement = { en: "Please choose another time.", ur: "براہ کرم کوئی اور وقت منتخب کریں۔", roman: "Baraye meharbani koi aur waqt chunein." };

/** Builds the spoken text for one event. Never throws. */
export function buildAnnouncement(i: AnnounceInput): Announcement {
  const doc = i.doctorId ? getDoctor(i.doctorId) : undefined;
  const docEn = doc?.name ?? "the doctor";
  const docUr = (i.doctorId && UR_DOCTOR[i.doctorId]) || "ڈاکٹر";
  const has = !!(i.date && i.time);
  const sEn = has ? slotEn(i.date!, i.time!) : "";
  const sUr = has ? slotUr(i.date!, i.time!) : "";
  const sRo = has ? slotRoman(i.date!, i.time!) : "";
  const who = i.patientName?.trim() || "A patient";
  const staff = i.audience === "staff";

  switch (i.kind) {
    case "BOOKED":
      return staff
        ? { en: `New booking. ${who} with ${docEn}, ${sEn}.`, ur: `نئی بکنگ۔ ${who}، ${docUr} کے ساتھ، ${sUr}۔`, roman: `Nayi booking. ${who}, ${docEn} ke saath, ${sRo}.` }
        : {
            en: `Your appointment with ${docEn} is booked for ${sEn}.`,
            ur: `آپ کی اپائنٹمنٹ ${docUr} کے ساتھ ${sUr} بک ہو گئی ہے۔`,
            roman: `Aap ki appointment ${docEn} ke saath ${sRo} book ho gayi hai.`,
          };
    case "RESCHEDULED":
      return staff
        ? { en: `Rescheduled. ${who} with ${docEn}, now ${sEn}.`, ur: `وقت تبدیل۔ ${who}، ${docUr} کے ساتھ، اب ${sUr}۔`, roman: `Waqt tabdeel. ${who}, ${docEn} ke saath, ab ${sRo}.` }
        : {
            en: `Your appointment with ${docEn} has moved to ${sEn}.`,
            ur: `آپ کی اپائنٹمنٹ ${docUr} کے ساتھ اب ${sUr} ہے۔`,
            roman: `Aap ki appointment ${docEn} ke saath ab ${sRo} hai.`,
          };
    case "CANCELLED":
      return staff
        ? { en: `Cancelled. ${who} with ${docEn}, ${sEn}.`, ur: `منسوخ۔ ${who}، ${docUr} کے ساتھ، ${sUr}۔`, roman: `Cancel. ${who}, ${docEn} ke saath, ${sRo}.` }
        : {
            en: `Your appointment with ${docEn} on ${sEn} has been cancelled.`,
            ur: `آپ کی ${docUr} کے ساتھ ${sUr} والی اپائنٹمنٹ منسوخ ہو گئی ہے۔`,
            roman: `Aap ki ${docEn} ke saath ${sRo} wali appointment cancel ho gayi hai.`,
          };
    case "COMPLETED":
      return {
        en: staff ? `Visit completed. ${who} with ${docEn}.` : `Your visit with ${docEn} is marked completed.`,
        ur: staff ? `معائنہ مکمل۔ ${who}، ${docUr}۔` : `${docUr} کے ساتھ آپ کا معائنہ مکمل ہو گیا ہے۔`,
        roman: staff ? `Visit mukammal. ${who}, ${docEn}.` : `${docEn} ke saath aap ki visit mukammal ho gayi hai.`,
      };
    case "NO_SHOW":
      return {
        en: staff ? `Missed appointment. ${who} with ${docEn}.` : `You missed your appointment with ${docEn}.`,
        ur: staff ? `غیر حاضری۔ ${who}، ${docUr}۔` : `آپ ${docUr} کے ساتھ اپنی اپائنٹمنٹ پر نہیں آئے۔`,
        roman: staff ? `Ghair haazri. ${who}, ${docEn}.` : `Aap ${docEn} ke saath apni appointment par nahi aaye.`,
      };
    case "FAILED": {
      const r = (i.failCode && FAIL_REASON[i.failCode]) || FAIL_DEFAULT;
      const what =
        i.action === "CANCEL"
          ? { en: "Sorry, the appointment could not be cancelled.", ur: "معذرت، اپائنٹمنٹ منسوخ نہیں ہو سکی۔", roman: "Maazrat, appointment cancel nahi ho saki." }
          : i.action === "RESCHEDULE"
            ? { en: "Sorry, the appointment could not be moved.", ur: "معذرت، اپائنٹمنٹ کا وقت تبدیل نہیں ہو سکا۔", roman: "Maazrat, appointment ka waqt tabdeel nahi ho saka." }
            : { en: "Sorry, the appointment could not be booked.", ur: "معذرت، اپائنٹمنٹ بک نہیں ہو سکی۔", roman: "Maazrat, appointment book nahi ho saki." };
      return { en: `${what.en} ${r.en}`, ur: `${what.ur} ${r.ur}`, roman: `${what.roman} ${r.roman}` };
    }
  }
}

/** Generic fallback for notifications without stored speech. */
export function genericAnnouncement(title: string): Announcement {
  return { en: title, ur: "آپ کے لیے ایک نئی اطلاع ہے۔", roman: "Aap ke liye ek nayi itlaa hai." };
}
