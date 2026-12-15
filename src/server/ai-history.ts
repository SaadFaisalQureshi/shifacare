// Read-only history helpers for the AI assistant. Always scoped by the SESSION patient id.
import { desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { appointments, changeLog, chatArchive } from "@/db/schema";
import { getDoctor } from "@/lib/clinic";
import {
  gistOfMessages,
  type HistoryAppointment,
  type HistoryEvent,
} from "@/ai/history-format";

export interface PatientHistory {
  appointments: HistoryAppointment[];
  events: HistoryEvent[];
}

export async function getPatientHistory(patientId: string, limit = 30): Promise<PatientHistory> {
  const n = Math.max(1, Math.min(limit, 30));
  const rows = await db
    .select()
    .from(appointments)
    .where(eq(appointments.patientId, patientId))
    .orderBy(desc(appointments.date), desc(appointments.time))
    .limit(60);
  const byId = new Map(rows.map((r) => [r.id, r]));
  const apps: HistoryAppointment[] = rows
    .slice(0, n)
    .map((r) => {
      const d = getDoctor(r.doctorId);
      return { id: r.id, doctorName: d?.name ?? r.doctorId, speciality: d?.speciality ?? "", date: r.date, time: r.time, status: r.status };
    });
  if (rows.length === 0) return { appointments: apps, events: [] };
  const logs = await db
    .select()
    .from(changeLog)
    .where(inArray(changeLog.appointmentId, [...byId.keys()]))
    .orderBy(desc(changeLog.at))
    .limit(n);
  const events: HistoryEvent[] = logs.map((l) => ({
    at: l.at.toISOString(),
    action: l.action,
    doctorName: getDoctor(byId.get(l.appointmentId)?.doctorId ?? "")?.name ?? "doctor",
    oldDate: l.oldDate,
    oldTime: l.oldTime,
    newDate: l.newDate,
    newTime: l.newTime,
    by: l.byLabel,
  }));
  return { appointments: apps, events };
}

export interface ArchivedChatGist {
  id: string;
  title: string;
  createdAt: string;
  gist: string;
}

export async function getArchivedChatSummaries(patientId: string, count = 3): Promise<ArchivedChatGist[]> {
  const rows = await db
    .select()
    .from(chatArchive)
    .where(eq(chatArchive.patientId, patientId))
    .orderBy(desc(chatArchive.createdAt))
    .limit(Math.max(1, Math.min(count, 3)));
  return rows
    .map((r) => ({ id: r.id, title: r.title, createdAt: r.createdAt.toISOString(), gist: gistOfMessages(r.messages) }))
    .filter((g) => g.gist);
}
