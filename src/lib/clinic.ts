// SINGLE SOURCE OF TRUTH for clinic rules. Pure functions only (no DB, no I/O).
// Imported by backend (validation), AI (prompt calendar + tools) and frontend (display).
// Dates are clinic-local strings: date "YYYY-MM-DD", time "HH:MM". No timezone math needed.

export type DoctorId = "nadia" | "kashif" | "amna";

export interface Doctor {
  id: DoctorId;
  name: string; // "Dr. Nadia Rehman"
  shortName: string; // "Dr. Nadia"
  speciality: string;
  aliases: string[]; // words a patient may use
  workingDays: number[]; // 0=Sun ... 6=Sat
  start: string; // "10:00" first slot
  end: string; // "13:00" closing; last slot = end - 30min
}

export const SLOT_MINUTES = 30;

export const DOCTORS: Doctor[] = [
  {
    id: "nadia",
    name: "Dr. Nadia Rehman",
    shortName: "Dr. Nadia",
    speciality: "General Physician",
    aliases: ["nadia", "general physician", "gp", "physician", "general doctor", "family doctor"],
    workingDays: [1, 2, 3, 4, 5],
    start: "10:00",
    end: "13:00",
  },
  {
    id: "kashif",
    name: "Dr. Kashif Mir",
    shortName: "Dr. Kashif",
    speciality: "Dentist",
    aliases: ["kashif", "dentist", "dental", "teeth", "daant"],
    workingDays: [1, 3, 5],
    start: "15:00",
    end: "18:00",
  },
  {
    id: "amna",
    name: "Dr. Amna Farooq",
    shortName: "Dr. Amna",
    speciality: "Paediatrician (children)",
    aliases: ["amna", "paediatrician", "pediatrician", "child", "children", "kids", "bacha", "bachay"],
    workingDays: [2, 4],
    start: "11:00",
    end: "14:00",
  },
];

export const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function getDoctor(id: string): Doctor | undefined {
  return DOCTORS.find((d) => d.id === id);
}

/** Clinic "now" from env (CLINIC_TODAY / CLINIC_TIME). Never hard-code the date elsewhere. */
export function clinicNow(): { date: string; time: string } {
  return {
    date: process.env.CLINIC_TODAY || process.env.NEXT_PUBLIC_CLINIC_TODAY || "2026-12-15",
    time: process.env.CLINIC_TIME || "09:00",
  };
}

// ---------- date helpers (UTC arithmetic on calendar dates, immune to TZ drift) ----------
function toUTC(date: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
export function isValidDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  return toUTC(date).toISOString().slice(0, 10) === date;
}
export function addDays(date: string, n: number): string {
  const dt = toUTC(date);
  dt.setUTCDate(dt.getUTCDate() + n);
  return dt.toISOString().slice(0, 10);
}
export function weekday(date: string): number {
  return toUTC(date).getUTCDay();
}
export function toMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}
export function fromMinutes(min: number): string {
  return `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
}

/** "Friday 18 December 2026" */
export function formatDateLong(date: string): string {
  const dt = toUTC(date);
  return `${DAY_NAMES[dt.getUTCDay()]} ${dt.getUTCDate()} ${MONTHS[dt.getUTCMonth()]} ${dt.getUTCFullYear()}`;
}
/** "Fri 18 Dec" */
export function formatDateShort(date: string): string {
  const dt = toUTC(date);
  return `${DAY_NAMES[dt.getUTCDay()].slice(0, 3)} ${dt.getUTCDate()} ${MONTHS[dt.getUTCMonth()].slice(0, 3)}`;
}
/** "Friday 18 December 2026 at 11:00" */
export function formatSlotLong(date: string, time: string): string {
  return `${formatDateLong(date)} at ${time}`;
}

/** All slot start times for a doctor on a working day (ignores bookings). */
export function slotTimes(doctor: Doctor): string[] {
  const out: string[] = [];
  for (let t = toMinutes(doctor.start); t + SLOT_MINUTES <= toMinutes(doctor.end); t += SLOT_MINUTES) out.push(fromMinutes(t));
  return out;
}

export type SlotIssue =
  | "INVALID_DATE"
  | "INVALID_TIME"
  | "UNKNOWN_DOCTOR"
  | "CLINIC_CLOSED" // Sat/Sun
  | "DOCTOR_OFF" // doctor not working that weekday
  | "OUTSIDE_HOURS"
  | "NOT_ON_SLOT" // not :00 / :30
  | "IN_PAST";

/** Rule check without bookings. Returns null when the slot is a legal working slot. */
export function checkSlotRules(doctorId: string, date: string, time: string): { issue: SlotIssue; message: string } | null {
  const doctor = getDoctor(doctorId);
  if (!doctor) return { issue: "UNKNOWN_DOCTOR", message: `Unknown doctor "${doctorId}".` };
  if (!isValidDate(date)) return { issue: "INVALID_DATE", message: `"${date}" is not a valid date.` };
  if (!/^\d{2}:\d{2}$/.test(time)) return { issue: "INVALID_TIME", message: `"${time}" is not a valid time.` };
  const wd = weekday(date);
  const now = clinicNow();
  if (date < now.date || (date === now.date && time <= now.time))
    return { issue: "IN_PAST", message: `${formatSlotLong(date, time)} is in the past.` };
  if (wd === 0 || wd === 6) return { issue: "CLINIC_CLOSED", message: `The clinic is closed on ${DAY_NAMES[wd]}s.` };
  if (!doctor.workingDays.includes(wd))
    return {
      issue: "DOCTOR_OFF",
      message: `${doctor.name} does not work on ${DAY_NAMES[wd]}s. ${doctor.shortName} works ${doctor.workingDays.map((d) => DAY_NAMES[d]).join(", ")}, ${doctor.start}-${doctor.end}.`,
    };
  const m = toMinutes(time);
  if (m % SLOT_MINUTES !== 0) return { issue: "NOT_ON_SLOT", message: `Appointments start on the hour or half hour (e.g. 10:00, 10:30).` };
  if (m < toMinutes(doctor.start) || m + SLOT_MINUTES > toMinutes(doctor.end))
    return {
      issue: "OUTSIDE_HOURS",
      message: `${doctor.shortName} sees patients ${doctor.start}-${doctor.end}; the last slot starts at ${fromMinutes(toMinutes(doctor.end) - SLOT_MINUTES)}.`,
    };
  return null;
}

/** Calendar of the next N days relative to clinic today, with Roman-Urdu labels. Used in the AI prompt. */
export function upcomingCalendar(days = 21): { date: string; label: string; open: boolean }[] {
  const today = clinicNow().date;
  const out: { date: string; label: string; open: boolean }[] = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(today, i);
    const wd = weekday(date);
    const tags: string[] = [];
    if (i === 0) tags.push("today / aaj");
    if (i === 1) tags.push("tomorrow / kal");
    if (i === 2) tags.push("day after tomorrow / parson");
    if (i >= 1 && i <= 6) tags.push(`this ${DAY_NAMES[wd]}`);
    if (i >= 7 && i <= 13) tags.push(`next ${DAY_NAMES[wd]} / agla ${DAY_NAMES[wd]}`);
    out.push({ date, label: `${formatDateLong(date)}${tags.length ? ` (${tags.join(", ")})` : ""}`, open: wd !== 0 && wd !== 6 });
  }
  return out;
}
