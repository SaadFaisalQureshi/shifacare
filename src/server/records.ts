import { and, desc, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";
import { db } from "@/db";
import { appointments, medicalRecords, users } from "@/db/schema";
import { formatDateLong, getDoctor, isValidDate } from "@/lib/clinic";
import type { MedicalRecordView, SessionUser } from "@/lib/contracts";
import { ApiError } from "./http";
import { createNotifications } from "./notify";

const UUID = /^[0-9a-f-]{36}$/i;
const note = (max: number) => z.string().trim().max(max).transform((v) => (v === "" ? null : v)).nullable();
const date = z.string().refine(isValidDate, "visitDate must be a valid YYYY-MM-DD date");

export const RecordCreate = z.object({
  patientId: z.string().regex(UUID),
  appointmentId: z.string().regex(UUID).nullable().optional(),
  visitDate: date,
  complaint: note(2000).optional(),
  diagnosis: note(2000).optional(),
  notes: note(4000).optional(),
  prescription: note(2000).optional(),
  followUp: note(1000).optional(),
});
export const RecordPatch = RecordCreate.omit({ patientId: true, appointmentId: true }).partial();

const patientU = alias(users, "patient_u");
const authorU = alias(users, "author_u");

async function selectViews(where: ReturnType<typeof and> | ReturnType<typeof eq>): Promise<MedicalRecordView[]> {
  const rows = await db
    .select({ r: medicalRecords, patientName: patientU.name, authorName: authorU.name })
    .from(medicalRecords)
    .innerJoin(patientU, eq(patientU.id, medicalRecords.patientId))
    .leftJoin(authorU, eq(authorU.id, medicalRecords.authorId))
    .where(where)
    .orderBy(desc(medicalRecords.visitDate), desc(medicalRecords.createdAt));
  return rows.map(({ r, patientName, authorName }) => ({
    id: r.id,
    patientId: r.patientId,
    patientName,
    doctorId: r.doctorId,
    doctorName: getDoctor(r.doctorId)?.name ?? r.doctorId,
    authorName: authorName ?? getDoctor(r.doctorId)?.name ?? "",
    appointmentId: r.appointmentId,
    visitDate: r.visitDate,
    complaint: r.complaint,
    diagnosis: r.diagnosis,
    notes: r.notes,
    prescription: r.prescription,
    followUp: r.followUp,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  }));
}

/** Patient: own records only (patientId ignored). Doctor: any patient's records, patientId required. */
export async function listRecords(actor: SessionUser, patientId?: string): Promise<MedicalRecordView[]> {
  if (actor.role === "PATIENT") return selectViews(eq(medicalRecords.patientId, actor.id));
  if (actor.role !== "DOCTOR") throw new ApiError(403, "Forbidden");
  if (!patientId || !UUID.test(patientId)) throw new ApiError(400, "patientId is required");
  return selectViews(eq(medicalRecords.patientId, patientId));
}

function requireDoctor(actor: SessionUser): string {
  if (actor.role !== "DOCTOR" || !actor.doctorId) throw new ApiError(403, "Forbidden");
  return actor.doctorId;
}

export async function createRecord(actor: SessionUser, input: z.infer<typeof RecordCreate>): Promise<MedicalRecordView> {
  const doctorId = requireDoctor(actor);
  const [p] = await db.select({ id: users.id }).from(users).where(and(eq(users.id, input.patientId), eq(users.role, "PATIENT"))).limit(1);
  if (!p) throw new ApiError(404, "Patient not found");
  if (input.appointmentId) {
    const [a] = await db
      .select({ id: appointments.id })
      .from(appointments)
      .where(and(eq(appointments.id, input.appointmentId), eq(appointments.patientId, input.patientId)))
      .limit(1);
    if (!a) throw new ApiError(404, "Appointment not found for this patient");
  }
  const [row] = await db
    .insert(medicalRecords)
    .values({
      patientId: input.patientId,
      doctorId,
      authorId: actor.id,
      appointmentId: input.appointmentId ?? null,
      visitDate: input.visitDate,
      complaint: input.complaint ?? null,
      diagnosis: input.diagnosis ?? null,
      notes: input.notes ?? null,
      prescription: input.prescription ?? null,
      followUp: input.followUp ?? null,
    })
    .returning({ id: medicalRecords.id });
  try {
    await createNotifications([
      {
        userId: input.patientId,
        kind: "RECORD",
        title: "New medical record",
        body: `${getDoctor(doctorId)?.name ?? actor.name} added a visit record for ${formatDateLong(input.visitDate)}.`,
        link: "/patient",
      },
    ]);
  } catch (e) {
    console.error("[records] notify failed", e instanceof Error ? e.message : e);
  }
  return (await selectViews(eq(medicalRecords.id, row.id)))[0];
}

async function ownRecordId(actor: SessionUser, id: string): Promise<string> {
  const doctorId = requireDoctor(actor);
  if (!UUID.test(id)) throw new ApiError(404, "Record not found");
  const [r] = await db.select({ id: medicalRecords.id }).from(medicalRecords).where(and(eq(medicalRecords.id, id), eq(medicalRecords.doctorId, doctorId))).limit(1);
  if (!r) throw new ApiError(404, "Record not found");
  return r.id;
}

export async function updateRecord(actor: SessionUser, id: string, patch: z.infer<typeof RecordPatch>): Promise<MedicalRecordView> {
  const rid = await ownRecordId(actor, id);
  const set = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined));
  if (Object.keys(set).length === 0) throw new ApiError(400, "No fields to update");
  await db.update(medicalRecords).set({ ...set, updatedAt: new Date() }).where(eq(medicalRecords.id, rid));
  return (await selectViews(eq(medicalRecords.id, rid)))[0];
}

export async function deleteRecord(actor: SessionUser, id: string): Promise<{ ok: true }> {
  const rid = await ownRecordId(actor, id);
  await db.delete(medicalRecords).where(eq(medicalRecords.id, rid));
  return { ok: true };
}
