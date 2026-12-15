import bcrypt from "bcryptjs";
import { count, desc, eq, gte, and } from "drizzle-orm";
import { db } from "@/db";
import { appointments, emailOutbox, users } from "@/db/schema";
import { clinicNow } from "@/lib/clinic";
import type { AppointmentStatus, Role, UserAdminView } from "@/lib/contracts";
import { checkDoctorLink, checkSelfChange, type UpdateUserInput } from "./admin-rules";
import { ApiError } from "./http";
import { sendEmail } from "./notify";

type UserRow = typeof users.$inferSelect;

/** Never includes the password hash. */
export function toAdminView(u: UserRow): UserAdminView {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role,
    doctorId: u.doctorId,
    active: u.active,
    pendingApproval: u.pendingApproval,
    requestedSpeciality: u.requestedSpeciality,
    phone: u.phone,
    createdAt: u.createdAt.toISOString(),
  };
}

function isUniqueViolation(e: unknown): boolean {
  const err = e as { code?: string; cause?: { code?: string } };
  return err?.code === "23505" || err?.cause?.code === "23505";
}

export async function listUsers(): Promise<UserAdminView[]> {
  const rows = await db.select().from(users).orderBy(users.role, users.name);
  return rows.map(toAdminView);
}

export async function createUser(input: {
  name: string;
  email: string;
  role: Role;
  doctorId?: string | null;
  password: string;
  phone?: string | null;
}): Promise<UserAdminView> {
  const linkErr = checkDoctorLink(input.role, input.doctorId);
  if (linkErr) throw new ApiError(400, linkErr);
  const passwordHash = await bcrypt.hash(input.password, 10);
  try {
    const [row] = await db
      .insert(users)
      .values({
        name: input.name,
        email: input.email.toLowerCase(),
        role: input.role,
        doctorId: input.role === "DOCTOR" ? (input.doctorId ?? null) : null,
        phone: input.phone || null,
        passwordHash,
      })
      .returning();
    return toAdminView(row);
  } catch (e) {
    if (isUniqueViolation(e)) throw new ApiError(409, "A user with this email already exists");
    throw e;
  }
}

export async function updateUser(actorId: string, id: string, patch: UpdateUserInput): Promise<UserAdminView> {
  const [current] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  if (!current) throw new ApiError(404, "User not found");

  const selfErr = checkSelfChange(actorId === id, current, patch);
  if (selfErr) throw new ApiError(400, selfErr);

  const role = patch.role ?? current.role;
  // doctorId rules apply whenever role or doctorId is touched.
  let doctorId: string | null = current.doctorId;
  if (patch.role !== undefined || patch.doctorId !== undefined) {
    const nextDoctor = patch.doctorId !== undefined ? patch.doctorId : role === "DOCTOR" ? current.doctorId : null;
    const linkErr = checkDoctorLink(role, nextDoctor);
    if (linkErr) throw new ApiError(400, linkErr);
    doctorId = role === "DOCTOR" ? nextDoctor : null;
  }

  const set: Partial<typeof users.$inferInsert> = { role, doctorId };
  if (patch.name !== undefined) set.name = patch.name;
  if (patch.active !== undefined) {
    set.active = patch.active;
    // Approving (activate) or rejecting (keep inactive) both settle a pending sign-up.
    set.pendingApproval = false;
  }
  if (patch.phone !== undefined) set.phone = patch.phone || null;
  if (patch.password !== undefined) set.passwordHash = await bcrypt.hash(patch.password, 10);

  const [row] = await db.update(users).set(set).where(eq(users.id, id)).returning();
  if (current.pendingApproval && patch.active !== undefined) {
    const approved = patch.active;
    await sendEmail(
      row.email,
      approved ? "ShifaCare: your doctor account is approved" : "ShifaCare: your doctor sign-up",
      approved
        ? `Hello ${row.name}, your ShifaCare doctor account has been approved. You can now sign in.`
        : `Hello ${row.name}, your ShifaCare doctor sign-up was not approved. Please contact the clinic for details.`,
    ).catch(() => {});
  }
  return toAdminView(row);
}

export interface AdminStats {
  usersByRole: Record<Role, number>;
  appointmentsByStatus: Record<AppointmentStatus, number>;
  today: number;
  upcoming: number;
  emails: { SENT: number; SKIPPED: number; FAILED: number };
  recentEmails: { id: string; to: string; subject: string; status: string; error: string | null; createdAt: string }[];
}

export async function getAdminStats(): Promise<AdminStats> {
  const date = clinicNow().date;
  const [roleRows, statusRows, emailRows, upcomingRows, recent] = await Promise.all([
    db.select({ k: users.role, n: count() }).from(users).groupBy(users.role),
    db.select({ k: appointments.status, n: count() }).from(appointments).groupBy(appointments.status),
    db.select({ k: emailOutbox.status, n: count() }).from(emailOutbox).groupBy(emailOutbox.status),
    db
      .select({ date: appointments.date })
      .from(appointments)
      .where(and(eq(appointments.status, "BOOKED"), gte(appointments.date, date))),
    db.select().from(emailOutbox).orderBy(desc(emailOutbox.createdAt)).limit(20),
  ]);

  const usersByRole: Record<Role, number> = { PATIENT: 0, RECEPTION: 0, DOCTOR: 0, ADMIN: 0 };
  for (const r of roleRows) usersByRole[r.k] = Number(r.n);
  const appointmentsByStatus: Record<AppointmentStatus, number> = { BOOKED: 0, CANCELLED: 0, COMPLETED: 0, NO_SHOW: 0 };
  for (const r of statusRows) appointmentsByStatus[r.k] = Number(r.n);
  const emails = { SENT: 0, SKIPPED: 0, FAILED: 0 };
  for (const r of emailRows) emails[r.k] = Number(r.n);

  return {
    usersByRole,
    appointmentsByStatus,
    today: upcomingRows.filter((a) => a.date === date).length,
    upcoming: upcomingRows.length,
    emails,
    recentEmails: recent.map((e) => ({
      id: e.id,
      to: e.to,
      subject: e.subject,
      status: e.status,
      error: e.error,
      createdAt: e.createdAt.toISOString(),
    })),
  };
}
