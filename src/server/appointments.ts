import { and, asc, desc, eq, gte, lte, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { appointments, changeLog, proposals, users } from "@/db/schema";
import {
  addDays,
  checkSlotRules,
  clinicNow,
  DOCTORS,
  formatSlotLong,
  getDoctor,
  isValidDate,
  slotTimes,
  type Doctor,
  type DoctorId,
} from "@/lib/clinic";
import type {
  AppointmentView,
  AvailabilityResult,
  ChangeLogView,
  ConfirmResult,
  ProposalCard,
  ProposalInput,
  ProposalResult,
  SlotSuggestion,
} from "@/lib/contracts";
import { announceAppointment } from "./notify";
import { seedDemoData } from "./seed";
import { computeNearestFreeSlots, isUniqueViolation, SEARCH_DAYS } from "./slots";

export function listDoctors(): Doctor[] {
  return DOCTORS;
}

// ---------- helpers ----------
export type ApptRow = typeof appointments.$inferSelect;

export function toView(a: ApptRow, patientName: string): AppointmentView {
  const d = getDoctor(a.doctorId);
  return {
    id: a.id,
    patientId: a.patientId,
    patientName,
    doctorId: a.doctorId as DoctorId,
    doctorName: d?.name ?? a.doctorId,
    speciality: d?.speciality ?? "",
    date: a.date,
    time: a.time,
    status: a.status,
    reason: a.reason,
    updatedAt: a.updatedAt.toISOString(),
  };
}

async function bookedTimes(doctorId: string, from: string, to: string): Promise<Map<string, Set<string>>> {
  const rows = await db
    .select({ date: appointments.date, time: appointments.time })
    .from(appointments)
    .where(and(eq(appointments.doctorId, doctorId), eq(appointments.status, "BOOKED"), gte(appointments.date, from), lte(appointments.date, to)));
  const m = new Map<string, Set<string>>();
  for (const r of rows) (m.get(r.date) ?? m.set(r.date, new Set()).get(r.date)!).add(r.time);
  return m;
}

export async function nearestFreeSlots(doctorId: string, date: string, time?: string, limit = 3): Promise<SlotSuggestion[]> {
  if (!getDoctor(doctorId)) return [];
  const start = isValidDate(date) ? date : clinicNow().date;
  const map = await bookedTimes(doctorId, start, addDays(start, SEARCH_DAYS));
  return computeNearestFreeSlots(doctorId, start, time, limit, (d) => map.get(d) ?? new Set());
}

export async function slotIsTaken(doctorId: string, date: string, time: string, excludeId?: string): Promise<boolean> {
  const conds = [eq(appointments.doctorId, doctorId), eq(appointments.date, date), eq(appointments.time, time), eq(appointments.status, "BOOKED")];
  if (excludeId) conds.push(ne(appointments.id, excludeId));
  const [r] = await db.select({ id: appointments.id }).from(appointments).where(and(...conds)).limit(1);
  return !!r;
}

/** A patient can't be in two places at once: their other BOOKED appointment at this date/time, if any. */
export async function patientClash(patientId: string, date: string, time: string, excludeId?: string): Promise<string | null> {
  const conds = [eq(appointments.patientId, patientId), eq(appointments.date, date), eq(appointments.time, time), eq(appointments.status, "BOOKED")];
  if (excludeId) conds.push(ne(appointments.id, excludeId));
  const [r] = await db.select({ doctorId: appointments.doctorId }).from(appointments).where(and(...conds)).limit(1);
  return r ? r.doctorId : null;
}

export function clashMessage(doctorId: string, date: string, time: string): string {
  return `You already have an appointment with ${getDoctor(doctorId)?.name ?? "another doctor"} on ${formatSlotLong(date, time)}. Please pick a different time.`;
}

// ---------- availability ----------
export async function getAvailability(doctorId: string, date: string): Promise<AvailabilityResult> {
  const doctor = getDoctor(doctorId);
  if (!doctor) return { ok: false, issue: "UNKNOWN_DOCTOR", message: `Unknown doctor "${doctorId}".`, suggestions: [] };
  if (!isValidDate(date)) {
    const r = checkSlotRules(doctorId, date, doctor.start)!;
    return { ok: false, issue: r.issue, message: r.message, suggestions: await nearestFreeSlots(doctorId, clinicNow().date, undefined, 3) };
  }
  const legal = slotTimes(doctor).filter((t) => checkSlotRules(doctorId, date, t) === null);
  if (legal.length === 0) {
    // Pick the most informative rule failure for this day (first slot, or a later one if only early slots are in the past).
    const issues = slotTimes(doctor).map((t) => checkSlotRules(doctorId, date, t)!);
    const r = issues.find((i) => i.issue !== "IN_PAST") ?? issues[0];
    return { ok: false, issue: r.issue, message: r.message, suggestions: await nearestFreeSlots(doctorId, date, undefined, 3) };
  }
  const map = await bookedTimes(doctorId, date, date);
  const taken = map.get(date) ?? new Set<string>();
  return {
    ok: true,
    doctorId: doctor.id,
    date,
    free: legal.filter((t) => !taken.has(t)),
    booked: legal.filter((t) => taken.has(t)),
  };
}

// ---------- reads ----------
export async function getPatientAppointments(patientId: string): Promise<AppointmentView[]> {
  const rows = await db
    .select({ a: appointments, name: users.name })
    .from(appointments)
    .innerJoin(users, eq(users.id, appointments.patientId))
    .where(eq(appointments.patientId, patientId))
    .orderBy(sql`case when ${appointments.status} = 'BOOKED' then 0 else 1 end`, asc(appointments.date), asc(appointments.time));
  return rows.map((r) => toView(r.a, r.name));
}

export async function listAllAppointments(filter: { doctorId?: string; date?: string; patientId?: string }): Promise<AppointmentView[]> {
  const conds = [];
  if (filter.patientId) conds.push(eq(appointments.patientId, filter.patientId));
  if (filter.doctorId) conds.push(eq(appointments.doctorId, filter.doctorId));
  if (filter.date) conds.push(eq(appointments.date, filter.date));
  const rows = await db
    .select({ a: appointments, name: users.name })
    .from(appointments)
    .innerJoin(users, eq(users.id, appointments.patientId))
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(asc(appointments.date), asc(appointments.time));
  return rows.map((r) => toView(r.a, r.name));
}

export async function listChangeLog(limit = 50, filter: { doctorId?: string } = {}): Promise<ChangeLogView[]> {
  const rows = await db
    .select({ c: changeLog, patientName: users.name, doctorId: appointments.doctorId })
    .from(changeLog)
    .leftJoin(appointments, eq(appointments.id, changeLog.appointmentId))
    .leftJoin(users, eq(users.id, appointments.patientId))
    .where(filter.doctorId ? eq(appointments.doctorId, filter.doctorId) : undefined)
    .orderBy(desc(changeLog.at))
    .limit(Math.min(Math.max(limit, 1), 500));
  return rows.map(({ c, patientName, doctorId }) => ({
    id: c.id,
    appointmentId: c.appointmentId,
    action: c.action,
    oldDate: c.oldDate,
    oldTime: c.oldTime,
    newDate: c.newDate,
    newTime: c.newTime,
    byName: c.byLabel,
    patientName: patientName ?? "Unknown",
    doctorName: getDoctor(doctorId ?? "")?.name ?? "",
    at: c.at.toISOString(),
  }));
}

// ---------- proposals ----------
interface ProposalPayload {
  input: ProposalInput;
  resolved: { appointmentId?: string; doctorId: DoctorId; old: { date: string; time: string } | null; new: { date: string; time: string } | null; reason?: string };
  card: ProposalCard;
}

type Fail = Extract<ProposalResult, { ok: false }>;
const fail = (code: Fail["code"], message: string, suggestions: SlotSuggestion[] = []): Fail => ({ ok: false, code, message, suggestions });

async function resolveOwnAppointment(patientId: string, appointmentId?: string): Promise<{ appt: ApptRow } | Fail> {
  if (appointmentId) {
    const [a] = await db.select().from(appointments).where(eq(appointments.id, appointmentId)).limit(1);
    if (!a) return fail("NOT_FOUND", "I could not find that appointment.");
    if (a.patientId !== patientId) return fail("NOT_YOURS", "That appointment does not belong to you.");
    if (a.status !== "BOOKED") return fail("NOT_FOUND", "That appointment is already cancelled.");
    return { appt: a };
  }
  const mine = await db
    .select()
    .from(appointments)
    .where(and(eq(appointments.patientId, patientId), eq(appointments.status, "BOOKED")))
    .orderBy(asc(appointments.date), asc(appointments.time));
  if (mine.length === 0) return fail("NOT_FOUND", "You have no booked appointments.");
  if (mine.length > 1) {
    const list = mine.map((a) => `${getDoctor(a.doctorId)?.name} on ${formatSlotLong(a.date, a.time)}`).join("; ");
    return fail("BAD_INPUT", `You have ${mine.length} appointments (${list}). Which one do you mean?`);
  }
  return { appt: mine[0] };
}

export async function proposeChange(patientId: string, input: ProposalInput): Promise<ProposalResult> {
  let doctorId: string;
  let oldSlot: { date: string; time: string } | null = null;
  let newSlot: { date: string; time: string } | null = null;
  let appointmentId: string | undefined;

  if (input.action === "BOOK") {
    if (!input.doctorId || !input.date || !input.time) return fail("BAD_INPUT", "To book I need the doctor, date and time.");
    doctorId = input.doctorId;
    newSlot = { date: input.date, time: input.time };
  } else {
    const r = await resolveOwnAppointment(patientId, input.appointmentId);
    if ("ok" in r) return r;
    appointmentId = r.appt.id;
    oldSlot = { date: r.appt.date, time: r.appt.time };
    doctorId = input.action === "RESCHEDULE" ? (input.doctorId ?? r.appt.doctorId) : r.appt.doctorId;
    if (input.action === "RESCHEDULE") {
      if (!input.date && !input.time && !input.doctorId) return fail("BAD_INPUT", "Tell me the new date and/or time.");
      newSlot = { date: input.date ?? r.appt.date, time: input.time ?? r.appt.time };
      if (doctorId === r.appt.doctorId && newSlot.date === r.appt.date && newSlot.time === r.appt.time)
        return fail("NO_CHANGE", "That is the same slot as your current appointment.");
    }
  }

  const doctor = getDoctor(doctorId);
  if (!doctor) return fail("UNKNOWN_DOCTOR", `Unknown doctor "${doctorId}".`);

  if (newSlot) {
    const rule = checkSlotRules(doctor.id, newSlot.date, newSlot.time);
    if (rule) return fail(rule.issue, rule.message, await nearestFreeSlots(doctor.id, newSlot.date, newSlot.time, 3));
    if (await slotIsTaken(doctor.id, newSlot.date, newSlot.time, appointmentId))
      return fail(
        "SLOT_TAKEN",
        `${doctor.name} is already booked at ${formatSlotLong(newSlot.date, newSlot.time)}.`,
        await nearestFreeSlots(doctor.id, newSlot.date, newSlot.time, 3),
      );
    const clash = await patientClash(patientId, newSlot.date, newSlot.time, appointmentId);
    if (clash) return fail("PATIENT_BUSY", clashMessage(clash, newSlot.date, newSlot.time), await nearestFreeSlots(doctor.id, newSlot.date, newSlot.time, 3));
  }

  let summary: string;
  if (input.action === "BOOK") summary = `Book an appointment with ${doctor.name} on ${formatSlotLong(newSlot!.date, newSlot!.time)}?`;
  else if (input.action === "CANCEL") summary = `Cancel your appointment with ${doctor.name} on ${formatSlotLong(oldSlot!.date, oldSlot!.time)}?`;
  else
    summary = `Move your appointment with ${doctor.name} from ${formatSlotLong(oldSlot!.date, oldSlot!.time)} to ${formatSlotLong(newSlot!.date, newSlot!.time)}?`;

  const id = crypto.randomUUID();
  const card: ProposalCard = { proposalId: id, action: input.action, doctorId: doctor.id, doctorName: doctor.name, old: oldSlot, new: newSlot, summary };
  const payload: ProposalPayload = {
    input,
    resolved: { appointmentId, doctorId: doctor.id, old: oldSlot, new: newSlot, reason: input.reason },
    card,
  };
  await db.transaction(async (tx) => {
    await tx.update(proposals).set({ status: "SUPERSEDED" }).where(and(eq(proposals.patientId, patientId), eq(proposals.status, "PENDING")));
    await tx.insert(proposals).values({ id, patientId, payload, status: "PENDING" });
  });
  return { ok: true, card };
}

export async function getPendingProposal(patientId: string): Promise<ProposalCard | null> {
  const [p] = await db
    .select()
    .from(proposals)
    .where(and(eq(proposals.patientId, patientId), eq(proposals.status, "PENDING")))
    .orderBy(desc(proposals.createdAt))
    .limit(1);
  return p ? (p.payload as ProposalPayload).card : null;
}

export async function cancelProposal(patientId: string, proposalId: string): Promise<{ ok: true }> {
  await db
    .update(proposals)
    .set({ status: "CANCELLED" })
    .where(and(eq(proposals.id, proposalId), eq(proposals.patientId, patientId), eq(proposals.status, "PENDING")));
  return { ok: true };
}

class ConfirmAbort extends Error {
  constructor(public result: Extract<ConfirmResult, { ok: false }>) {
    super(result.message);
  }
}

export async function confirmProposal(patientId: string, proposalId: string): Promise<ConfirmResult> {
  if (!/^[0-9a-f-]{36}$/i.test(proposalId)) return { ok: false, code: "NOT_FOUND", message: "Proposal not found.", suggestions: [] };
  const [p] = await db.select().from(proposals).where(and(eq(proposals.id, proposalId), eq(proposals.patientId, patientId))).limit(1);
  if (!p) return { ok: false, code: "NOT_FOUND", message: "Proposal not found.", suggestions: [] };
  if (p.status !== "PENDING")
    return { ok: false, code: "EXPIRED", message: "This request is no longer active. Please ask again if you still want the change.", suggestions: [] };

  const { resolved, input } = p.payload as ProposalPayload;
  const doctor = getDoctor(resolved.doctorId)!;
  const [patient] = await db.select({ name: users.name }).from(users).where(eq(users.id, patientId)).limit(1);
  const label = `${patient?.name ?? "Patient"} (patient)`;

  let oldDoctorId: string | undefined;
  try {
    const { appt, action, message } = await db.transaction(async (tx) => {
      const slotFail = async (code: "SLOT_TAKEN" | "INVALID" | "PATIENT_BUSY", msg: string) =>
        new ConfirmAbort({ ok: false, code, message: msg, suggestions: await nearestFreeSlots(doctor.id, resolved.new!.date, resolved.new!.time, 3) });

      if (resolved.new) {
        const rule = checkSlotRules(doctor.id, resolved.new.date, resolved.new.time);
        if (rule) throw await slotFail("INVALID", rule.message);
      }
      let row: ApptRow;
      let act: "BOOKED" | "RESCHEDULED" | "CANCELLED";
      let msg: string;
      if (input.action === "BOOK") {
        if (await slotIsTaken(doctor.id, resolved.new!.date, resolved.new!.time))
          throw await slotFail("SLOT_TAKEN", `Sorry, ${formatSlotLong(resolved.new!.date, resolved.new!.time)} was just taken.`);
        const clash = await patientClash(patientId, resolved.new!.date, resolved.new!.time);
        if (clash) throw await slotFail("PATIENT_BUSY", clashMessage(clash, resolved.new!.date, resolved.new!.time));
        [row] = await tx
          .insert(appointments)
          .values({ patientId, doctorId: doctor.id, date: resolved.new!.date, time: resolved.new!.time, status: "BOOKED", reason: resolved.reason ?? null })
          .returning();
        act = "BOOKED";
        msg = `Booked: ${doctor.name} on ${formatSlotLong(row.date, row.time)}.`;
      } else {
        const [cur] = await tx
          .select()
          .from(appointments)
          .where(and(eq(appointments.id, resolved.appointmentId!), eq(appointments.patientId, patientId), eq(appointments.status, "BOOKED")))
          .for("update");
        if (!cur) throw new ConfirmAbort({ ok: false, code: "NOT_FOUND", message: "That appointment is no longer active.", suggestions: [] });
        oldDoctorId = cur.doctorId;
        if (input.action === "CANCEL") {
          [row] = await tx.update(appointments).set({ status: "CANCELLED", updatedAt: new Date() }).where(eq(appointments.id, cur.id)).returning();
          act = "CANCELLED";
          msg = `Cancelled your appointment with ${doctor.name} on ${formatSlotLong(cur.date, cur.time)}.`;
        } else {
          if (await slotIsTaken(doctor.id, resolved.new!.date, resolved.new!.time, cur.id))
            throw await slotFail("SLOT_TAKEN", `Sorry, ${formatSlotLong(resolved.new!.date, resolved.new!.time)} was just taken.`);
          const clash = await patientClash(patientId, resolved.new!.date, resolved.new!.time, cur.id);
          if (clash) throw await slotFail("PATIENT_BUSY", clashMessage(clash, resolved.new!.date, resolved.new!.time));
          [row] = await tx
            .update(appointments)
            .set({ doctorId: doctor.id, date: resolved.new!.date, time: resolved.new!.time, updatedAt: new Date() })
            .where(eq(appointments.id, cur.id))
            .returning();
          act = "RESCHEDULED";
          msg = `Done: your appointment with ${doctor.name} is now on ${formatSlotLong(row.date, row.time)}.`;
        }
      }
      await tx.insert(changeLog).values({
        appointmentId: row.id,
        action: act,
        oldDate: resolved.old?.date ?? null,
        oldTime: resolved.old?.time ?? null,
        newDate: act === "CANCELLED" ? null : row.date,
        newTime: act === "CANCELLED" ? null : row.time,
        byUserId: patientId,
        byLabel: label,
      });
      await tx.update(proposals).set({ status: "CONFIRMED" }).where(eq(proposals.id, proposalId));
      return { appt: row, action: act, message: msg };
    });
    await announceAppointment({
      kind: action,
      patientId,
      doctorId: appt.doctorId,
      date: action === "CANCELLED" ? (resolved.old?.date ?? appt.date) : appt.date,
      time: action === "CANCELLED" ? (resolved.old?.time ?? appt.time) : appt.time,
      old: action === "BOOKED" || !resolved.old ? null : { ...resolved.old, doctorId: oldDoctorId },
      actorId: patientId,
      actorLabel: label,
    }).catch(() => {});
    return { ok: true, message, appointment: toView(appt, patient?.name ?? "") };
  } catch (e) {
    if (e instanceof ConfirmAbort) return e.result;
    if (isUniqueViolation(e)) {
      const nw = resolved.new!;
      return {
        ok: false,
        code: "SLOT_TAKEN",
        message: `Sorry, ${formatSlotLong(nw.date, nw.time)} was just taken by someone else.`,
        suggestions: await nearestFreeSlots(doctor.id, nw.date, nw.time, 3),
      };
    }
    throw e;
  }
}

export async function resetDemoData(): Promise<void> {
  await seedDemoData();
}

