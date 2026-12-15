import bcrypt from "bcryptjs";
import { and, asc, eq, ilike, or } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import type { AppointmentView, PatientProfile, Role } from "@/lib/contracts";
import { getPatientAppointments } from "./appointments";
import { ApiError } from "./http";
import { canSeeHealth, escapeLike, generateTempPassword, scopePatch, type ProfilePatchInput } from "./patient-fields";

type UserRow = typeof users.$inferSelect;
const UUID = /^[0-9a-f-]{36}$/i;

export function toProfile(u: UserRow, includeHealth: boolean): PatientProfile {
  const base: PatientProfile = {
    id: u.id,
    name: u.name,
    email: u.email,
    phone: u.phone,
    dateOfBirth: u.dateOfBirth,
    gender: u.gender,
    emergencyContact: u.emergencyContact,
    createdAt: u.createdAt.toISOString(),
  };
  return includeHealth ? { ...base, bloodGroup: u.bloodGroup, allergies: u.allergies, conditions: u.conditions, medications: u.medications } : base;
}

async function loadPatient(id: string): Promise<UserRow> {
  if (!UUID.test(id)) throw new ApiError(404, "Patient not found");
  const [u] = await db.select().from(users).where(and(eq(users.id, id), eq(users.role, "PATIENT"))).limit(1);
  if (!u) throw new ApiError(404, "Patient not found");
  return u;
}

export async function searchPatients(role: Role, q: string): Promise<PatientProfile[]> {
  const term = q.trim();
  const like = `%${escapeLike(term)}%`;
  const rows = await db
    .select()
    .from(users)
    .where(and(eq(users.role, "PATIENT"), term ? or(ilike(users.name, like), ilike(users.email, like), ilike(users.phone, like)) : undefined))
    .orderBy(asc(users.name))
    .limit(50);
  const health = canSeeHealth(role);
  return rows.map((u) => toProfile(u, health));
}

export interface RegisterInput {
  name: string;
  email: string;
  phone?: string | null;
  dateOfBirth?: string | null;
  gender?: string | null;
  emergencyContact?: string | null;
}

export async function registerPatient(input: RegisterInput): Promise<{ patient: PatientProfile; tempPassword: string }> {
  const email = input.email.trim().toLowerCase();
  const [exists] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (exists) throw new ApiError(409, "That email is already registered");
  const tempPassword = generateTempPassword();
  const passwordHash = await bcrypt.hash(tempPassword, 10);
  try {
    const [u] = await db
      .insert(users)
      .values({
        email,
        name: input.name,
        role: "PATIENT",
        passwordHash,
        phone: input.phone ?? null,
        dateOfBirth: input.dateOfBirth ?? null,
        gender: input.gender ?? null,
        emergencyContact: input.emergencyContact ?? null,
      })
      .returning();
    return { patient: toProfile(u, false), tempPassword };
  } catch (e) {
    if ((e as { code?: string }).code === "23505") throw new ApiError(409, "That email is already registered");
    throw e;
  }
}

export async function getPatientDetail(role: Role, id: string): Promise<{ patient: PatientProfile; appointments: AppointmentView[] }> {
  const u = await loadPatient(id);
  return { patient: toProfile(u, canSeeHealth(role)), appointments: await getPatientAppointments(u.id) };
}

async function applyPatch(id: string, allowed: Record<string, string | null>, includeHealth: boolean): Promise<PatientProfile> {
  if (Object.keys(allowed).length === 0) throw new ApiError(400, "No editable fields supplied");
  if ("name" in allowed && !allowed.name) throw new ApiError(400, "Name cannot be empty");
  const [u] = await db.update(users).set(allowed).where(and(eq(users.id, id), eq(users.role, "PATIENT"))).returning();
  if (!u) throw new ApiError(404, "Patient not found");
  return toProfile(u, includeHealth);
}

/** Staff edit: reception/admin contact fields, doctors health fields. */
export async function updatePatient(role: Role, id: string, patch: ProfilePatchInput): Promise<PatientProfile> {
  const u = await loadPatient(id);
  const { allowed, rejected } = scopePatch(role, patch);
  if (rejected.length) throw new ApiError(403, `Your role cannot edit: ${rejected.join(", ")}`);
  return applyPatch(u.id, allowed, canSeeHealth(role));
}

export async function getOwnProfile(userId: string): Promise<PatientProfile> {
  return toProfile(await loadPatient(userId), true);
}

export async function updateOwnProfile(userId: string, patch: ProfilePatchInput): Promise<PatientProfile> {
  await loadPatient(userId);
  const { allowed } = scopePatch("PATIENT", patch, true);
  return applyPatch(userId, allowed, true);
}
