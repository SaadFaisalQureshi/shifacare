import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "@/db";
import { users } from "@/db/schema";
import type { DoctorId } from "@/lib/clinic";
import type { Role, SessionUser } from "@/lib/contracts";
import { ApiError } from "./http";
import { SESSION_COOKIE, SESSION_MAX_AGE, signSession, verifySession } from "./token";

function toSessionUser(u: typeof users.$inferSelect): SessionUser {
  return { id: u.id, email: u.email, name: u.name, role: u.role, doctorId: (u.doctorId as DoctorId | null) ?? null };
}

// Used to keep timing similar when the email is unknown.
const DUMMY_HASH = "$2b$10$YD3lR1XeKfL/1GG5.wKEseBOxiUe5ostSIMpJZSUvaD2vTIzpt7n2";

export async function login(email: string, password: string): Promise<SessionUser | null> {
  const [u] = await db.select().from(users).where(eq(users.email, email.trim().toLowerCase())).limit(1);
  const ok = await bcrypt.compare(password, u?.passwordHash ?? DUMMY_HASH);
  if (!u || !ok) return null;
  if (!u.active) {
    if (u.pendingApproval) throw new ApiError(403, "Your doctor account is waiting for admin approval. You can sign in once it is approved.");
    return null;
  }
  const token = await signSession(u.id, u.role);
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
  return toSessionUser(u);
}

export async function logout(): Promise<void> {
  (await cookies()).set(SESSION_COOKIE, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 });
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const s = await verifySession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!s) return null;
  const [u] = await db.select().from(users).where(eq(users.id, s.userId)).limit(1);
  return u && u.active ? toSessionUser(u) : null;
}

/** Throws ApiError 401 (no session) or 403 (role not allowed). */
export async function requireRole(...roles: Role[]): Promise<SessionUser> {
  const u = await getSessionUser();
  if (!u) throw new ApiError(401, "Not signed in");
  if (!roles.includes(u.role)) throw new ApiError(403, "Forbidden");
  return u;
}
