/**
 * Direct (non-AI) appointment actions from forms and staff screens: book, reschedule, cancel,
 * and mark a visit COMPLETED / NO_SHOW. Every action is role-scoped, rule-checked, logged in
 * change_log and announced (in-app + email) to patient, doctor and front desk.
 */
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { appointments, changeLog, users } from "@/db/schema";
import { checkSlotRules, clinicNow, formatSlotLong, getDoctor } from "@/lib/clinic";
import type { DirectResult, SessionUser } from "@/lib/contracts";
import { clashMessage, nearestFreeSlots, patientClash, slotIsTaken, toView, type ApptRow } from "./appointments";
import { ApiError } from "./http";
import { announceAppointment } from "./notify";
import { isUniqueViolation } from "./slots";

const ROLE_WORD = { PATIENT: "patient", RECEPTION: "front desk", DOCTOR: "doctor", ADMIN: "admin" } as const;
export const actorLabel = (a: SessionUser) => `${a.name} (${ROLE_WORD[a.role]})`;

type Fail = Extract<DirectResult, { ok: false }>;
class Abort extends Error {
  constructor(public result: Fail) {
    super(result.message);
  }
}
const fail = (code: string, message: string, suggestions: Fail["suggestions"] = []): Fail => ({ ok: false, code, message, suggestions });

/** Can this user act on this appointment at all? */
export function canTouchAppointment(actor: SessionUser, a: Pick<ApptRow, "patientId" | "doctorId">): boolean {
  if (actor.role === "RECEPTION" || actor.role === "ADMIN") return true;
  if (actor.role === "PATIENT") return a.patientId === actor.id;
  return actor.role === "DOCTOR" && a.doctorId === actor.doctorId;
}

async function patientName(id: string): Promise<string | null> {
  const [p] = await db.select({ name: users.name, role: users.role, active: users.active }).from(users).where(eq(users.id, id)).limit(1);
  return p && p.role === "PATIENT" && p.active ? p.name : null;
}

async function loadAppt(actor: SessionUser, id: string): Promise<ApptRow> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ApiError(404, "Appointment not found");
  const [a] = await db.select().from(appointments).where(eq(appointments.id, id)).limit(1);
  // Same 404 for "missing" and "not yours" so ids can't be probed.
  if (!a || !canTouchAppointment(actor, a)) throw new ApiError(404, "Appointment not found");
  return a;
}

async function slotProblem(patientId: string, doctorId: string, date: string, time: string, excludeId?: string): Promise<Fail | null> {
  const doctor = getDoctor(doctorId);
  if (!doctor) return fail("UNKNOWN_DOCTOR", `Unknown doctor "${doctorId}".`);
  const rule = checkSlotRules(doctorId, date, time);
  if (rule) return fail(rule.issue, rule.message, await nearestFreeSlots(doctorId, date, time, 3));
  if (await slotIsTaken(doctorId, date, time, excludeId))
    return fail("SLOT_TAKEN", `${doctor.name} is already booked at ${formatSlotLong(date, time)}.`, await nearestFreeSlots(doctorId, date, time, 3));
  const clash = await patientClash(patientId, date, time, excludeId);
  if (clash) return fail("PATIENT_BUSY", clashMessage(clash, date, time), await nearestFreeSlots(doctorId, date, time, 3));
  return null;
}

async function onUniqueViolation(e: unknown, doctorId: string, date: string, time: string): Promise<Fail> {
  if (e instanceof Abort) return e.result;
  if (isUniqueViolation(e))
    return fail("SLOT_TAKEN", `Sorry, ${formatSlotLong(date, time)} was just taken.`, await nearestFreeSlots(doctorId, date, time, 3));
  throw e;
}

// ---------------- book ----------------
export interface BookInput {
  patientId?: string;
  doctorId: string;
  date: string;
  time: string;
  reason?: string | null;
  forWhom?: string | null;
}

export async function directBook(actor: SessionUser, input: BookInput): Promise<DirectResult> {
  const patientId = actor.role === "PATIENT" ? actor.id : input.patientId;
  if (!patientId) return fail("BAD_INPUT", "Choose a patient.");
  if (actor.role === "DOCTOR" && input.doctorId !== actor.doctorId) throw new ApiError(403, "Doctors can only book into their own schedule");
  const name = await patientName(patientId);
  if (!name) return fail("NOT_FOUND", "Patient not found.");
  const problem = await slotProblem(patientId, input.doctorId, input.date, input.time);
  if (problem) return problem;

  try {
    const row = await db.transaction(async (tx) => {
      const [r] = await tx
        .insert(appointments)
        .values({
          patientId,
          doctorId: input.doctorId,
          date: input.date,
          time: input.time,
          status: "BOOKED",
          reason: input.reason?.trim() || null,
          forWhom: input.forWhom?.trim() || null,
        })
        .returning();
      await tx.insert(changeLog).values({
        appointmentId: r.id,
        action: "BOOKED",
        newDate: r.date,
        newTime: r.time,
        byUserId: actor.id,
        byLabel: actorLabel(actor),
      });
      return r;
    });
    await announceAppointment({ kind: "BOOKED", patientId, doctorId: row.doctorId, date: row.date, time: row.time, actorId: actor.id, actorLabel: actorLabel(actor) });
    const doctor = getDoctor(row.doctorId)!;
    return { ok: true, message: `Booked: ${doctor.name} on ${formatSlotLong(row.date, row.time)}.`, appointment: toView(row, name) };
  } catch (e) {
    return onUniqueViolation(e, input.doctorId, input.date, input.time);
  }
}

// ---------------- reschedule ----------------
export async function directReschedule(
  actor: SessionUser,
  id: string,
  input: { doctorId?: string; date: string; time: string },
): Promise<DirectResult> {
  const cur = await loadAppt(actor, id);
  if (cur.status !== "BOOKED") return fail("NOT_ACTIVE", "Only booked appointments can be rescheduled.");
  const doctorId = input.doctorId ?? cur.doctorId;
  if (actor.role === "DOCTOR" && doctorId !== actor.doctorId) throw new ApiError(403, "Doctors can only move appointments within their own schedule");
  if (doctorId === cur.doctorId && input.date === cur.date && input.time === cur.time) return fail("NO_CHANGE", "That is the same slot.");
  const problem = await slotProblem(cur.patientId, doctorId, input.date, input.time, cur.id);
  if (problem) return problem;

  try {
    const row = await db.transaction(async (tx) => {
      const [locked] = await tx.select().from(appointments).where(and(eq(appointments.id, cur.id), eq(appointments.status, "BOOKED"))).for("update");
      if (!locked) throw new Abort(fail("NOT_ACTIVE", "That appointment is no longer active."));
      const [r] = await tx
        .update(appointments)
        .set({ doctorId, date: input.date, time: input.time, updatedAt: new Date() })
        .where(eq(appointments.id, cur.id))
        .returning();
      await tx.insert(changeLog).values({
        appointmentId: r.id,
        action: "RESCHEDULED",
        oldDate: locked.date,
        oldTime: locked.time,
        newDate: r.date,
        newTime: r.time,
        byUserId: actor.id,
        byLabel: actorLabel(actor),
      });
      return r;
    });
    await announceAppointment({
      kind: "RESCHEDULED",
      patientId: row.patientId,
      doctorId: row.doctorId,
      date: row.date,
      time: row.time,
      old: { date: cur.date, time: cur.time, doctorId: cur.doctorId },
      actorId: actor.id,
      actorLabel: actorLabel(actor),
    });
    const name = (await patientName(row.patientId)) ?? "";
    return { ok: true, message: `Moved to ${getDoctor(row.doctorId)!.name} on ${formatSlotLong(row.date, row.time)}.`, appointment: toView(row, name) };
  } catch (e) {
    return onUniqueViolation(e, doctorId, input.date, input.time);
  }
}

// ---------------- status changes (cancel / completed / no-show) ----------------
export async function setAppointmentStatus(actor: SessionUser, id: string, status: "CANCELLED" | "COMPLETED" | "NO_SHOW"): Promise<DirectResult> {
  const cur = await loadAppt(actor, id);
  if (cur.status !== "BOOKED") return fail("NOT_ACTIVE", `This appointment is already ${cur.status.toLowerCase().replace("_", "-")}.`);
  if (status !== "CANCELLED") {
    if (actor.role === "PATIENT") throw new ApiError(403, "Only clinic staff can close a visit");
    const now = clinicNow();
    if (cur.date > now.date) return fail("TOO_EARLY", "A visit can only be closed on or after its date.");
  }
  try {
    const row = await db.transaction(async (tx) => {
      const [r] = await tx
        .update(appointments)
        .set({ status, updatedAt: new Date() })
        .where(and(eq(appointments.id, cur.id), eq(appointments.status, "BOOKED")))
        .returning();
      if (!r) throw new Abort(fail("NOT_ACTIVE", "That appointment is no longer active."));
      await tx.insert(changeLog).values({
        appointmentId: r.id,
        action: status,
        oldDate: r.date,
        oldTime: r.time,
        newDate: status === "CANCELLED" ? null : r.date,
        newTime: status === "CANCELLED" ? null : r.time,
        byUserId: actor.id,
        byLabel: actorLabel(actor),
      });
      return r;
    });
    await announceAppointment({ kind: status, patientId: row.patientId, doctorId: row.doctorId, date: row.date, time: row.time, actorId: actor.id, actorLabel: actorLabel(actor) });
    const name = (await patientName(row.patientId)) ?? "";
    const verb = { CANCELLED: "Cancelled", COMPLETED: "Marked completed", NO_SHOW: "Marked no-show" }[status];
    return { ok: true, message: `${verb}: ${getDoctor(row.doctorId)!.name} on ${formatSlotLong(row.date, row.time)}.`, appointment: toView(row, name) };
  } catch (e) {
    if (e instanceof Abort) return e.result;
    throw e;
  }
}
