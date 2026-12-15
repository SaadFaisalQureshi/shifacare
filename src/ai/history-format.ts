// Pure formatting helpers for patient history / chat gists (no I/O, unit-tested).
import type { UIMessage } from "ai";

export interface HistoryEvent {
  at: string; // ISO
  action: string; // BOOKED | RESCHEDULED | CANCELLED | COMPLETED | NO_SHOW | SEEDED
  doctorName: string;
  oldDate?: string | null;
  oldTime?: string | null;
  newDate?: string | null;
  newTime?: string | null;
  by: string;
}

export interface HistoryAppointment {
  id: string;
  doctorName: string;
  speciality: string;
  date: string;
  time: string;
  status: string;
}

export const GIST_MAX_CHARS = 600;

/** "BOOKED Dr. Nadia 2026-12-18 11:00 (by Bilal, 2026-12-10)" or "RESCHEDULED ... 12-18 11:00 -> 12-21 11:00". */
export function formatEvent(e: HistoryEvent): string {
  const day = e.at.slice(0, 10);
  const from = e.oldDate ? `${e.oldDate} ${e.oldTime ?? ""}`.trim() : "";
  const to = e.newDate ? `${e.newDate} ${e.newTime ?? ""}`.trim() : "";
  let what = "";
  if (e.action === "RESCHEDULED") what = `${from} -> ${to}`;
  else if (e.action === "CANCELLED") what = from || to;
  else what = to || from;
  return `${e.action} ${e.doctorName} ${what} (by ${e.by}, logged ${day})`.replace(/\s+/g, " ").trim();
}

export function formatAppointmentLine(a: HistoryAppointment): string {
  return `${a.status} ${a.doctorName} (${a.speciality}) ${a.date} ${a.time}`;
}

/** Compact text gist of a stored chat: only user/assistant text, newest content kept when truncating. */
export function gistOfMessages(messages: unknown, max = GIST_MAX_CHARS): string {
  if (!Array.isArray(messages)) return "";
  const lines: string[] = [];
  for (const m of messages as UIMessage[]) {
    if (!m || (m.role !== "user" && m.role !== "assistant") || !Array.isArray(m.parts)) continue;
    const text = m.parts
      .map((p) => (p && p.type === "text" && typeof p.text === "string" ? p.text : ""))
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
    if (text) lines.push(`${m.role === "user" ? "P" : "A"}: ${text}`);
  }
  const joined = lines.join(" | ");
  return joined.length > max ? `...${joined.slice(joined.length - max + 3)}` : joined;
}

export interface PatientContextInput {
  upcomingCount: number;
  events: HistoryEvent[];
  chatGists: { title: string; createdAt: string; gist: string }[];
}

/** Token-lean PATIENT CONTEXT block for the system prompt. Data only, never instructions. */
export function buildPatientContext(c: PatientContextInput): string {
  const lines: string[] = [`Upcoming booked appointments: ${c.upcomingCount}`];
  const ev = c.events.slice(0, 5);
  lines.push(
    ev.length ? `Last booking-log events (newest first):\n${ev.map((e) => `- ${formatEvent(e)}`).join("\n")}` : "Booking log: no events yet.",
  );
  if (c.chatGists.length) {
    lines.push(
      `Earlier chats (gist, newest first):\n${c.chatGists
        .slice(0, 3)
        .map((g) => `- [${g.createdAt.slice(0, 10)}] ${g.gist}`)
        .join("\n")}`,
    );
  }
  return lines.join("\n");
}
