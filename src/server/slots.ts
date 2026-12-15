// Pure slot logic (no DB). Unit-tested without a database.
import {
  addDays,
  checkSlotRules,
  formatDateShort,
  getDoctor,
  slotTimes,
  toMinutes,
  type DoctorId,
} from "@/lib/clinic";
import type { SlotSuggestion } from "@/lib/contracts";

export const SEARCH_DAYS = 14;

export function makeSuggestion(doctorId: DoctorId, date: string, time: string): SlotSuggestion {
  return { doctorId, date, time, label: `${formatDateShort(date)}, ${time}` };
}

/**
 * Closest free legal slots: same day first (ordered by distance from the requested time, ties earlier first),
 * then following days chronologically. `booked(date)` returns the set of taken HH:MM for that doctor/date.
 */
export function computeNearestFreeSlots(
  doctorId: string,
  date: string,
  time: string | undefined,
  limit: number,
  booked: (date: string) => Set<string>,
): SlotSuggestion[] {
  const doctor = getDoctor(doctorId);
  if (!doctor || limit <= 0) return [];
  const times = slotTimes(doctor);
  const target = time && /^\d{2}:\d{2}$/.test(time) ? toMinutes(time) : toMinutes(doctor.start);
  const out: SlotSuggestion[] = [];
  for (let i = 0; i <= SEARCH_DAYS && out.length < limit; i++) {
    const d = addDays(date, i);
    const taken = booked(d);
    const free = times.filter((t) => !taken.has(t) && checkSlotRules(doctor.id, d, t) === null);
    free.sort((a, b) => Math.abs(toMinutes(a) - target) - Math.abs(toMinutes(b) - target) || toMinutes(a) - toMinutes(b));
    for (const t of free) {
      if (out.length >= limit) break;
      out.push(makeSuggestion(doctor.id, d, t));
    }
  }
  return out;
}

export function isUniqueViolation(e: unknown): boolean {
  let cur: unknown = e;
  for (let i = 0; i < 4 && cur && typeof cur === "object"; i++) {
    if ((cur as { code?: string }).code === "23505") return true;
    cur = (cur as { cause?: unknown }).cause;
  }
  return false;
}
