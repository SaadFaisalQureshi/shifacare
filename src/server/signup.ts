import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { users } from "@/db/schema";
import { ApiError } from "./http";
import { createNotifications, sendEmail } from "./notify";
import { login } from "./session";
import type { SessionUser } from "@/lib/contracts";

export const SignupBody = z.object({
  role: z.enum(["PATIENT", "DOCTOR"]),
  name: z.string().trim().min(2, "Enter your full name").max(120),
  email: z.string().trim().toLowerCase().email("Enter a valid email").max(200),
  password: z.string().min(8, "Password must be at least 8 characters").max(200),
  phone: z.string().trim().max(40).optional().nullable(),
  // Doctors only: what they practise, shown to the admin who approves them.
  speciality: z.string().trim().max(80).optional().nullable(),
});
export type SignupInput = z.infer<typeof SignupBody>;

export type SignupResult = { status: "SIGNED_IN"; user: SessionUser } | { status: "PENDING_APPROVAL"; message: string };

/**
 * Patients are active immediately and signed in. Doctors are created inactive with
 * pending_approval = true; an admin links them to a doctor profile and activates them.
 */
export async function signup(input: SignupInput): Promise<SignupResult> {
  if (input.role === "DOCTOR" && !input.speciality) throw new ApiError(400, "Tell us your speciality");
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, input.email)).limit(1);
  if (existing) throw new ApiError(409, "An account with this email already exists. Try signing in.");

  const passwordHash = await bcrypt.hash(input.password, 10);
  const isDoctor = input.role === "DOCTOR";
  try {
    await db.insert(users).values({
      name: input.name,
      email: input.email,
      role: input.role,
      passwordHash,
      phone: input.phone || null,
      active: !isDoctor,
      pendingApproval: isDoctor,
      requestedSpeciality: isDoctor ? input.speciality : null,
    });
  } catch (e) {
    const code = (e as { code?: string; cause?: { code?: string } })?.code ?? (e as { cause?: { code?: string } })?.cause?.code;
    if (code === "23505") throw new ApiError(409, "An account with this email already exists. Try signing in.");
    throw e;
  }

  if (!isDoctor) {
    const user = await login(input.email, input.password);
    if (!user) throw new ApiError(500, "Account created, but sign-in failed. Please sign in.");
    return { status: "SIGNED_IN", user };
  }

  // Tell every admin there is a doctor to review (in-app + email, best effort).
  const admins = await db.select({ id: users.id, email: users.email }).from(users).where(eq(users.role, "ADMIN"));
  const title = "New doctor sign-up";
  const body = `${input.name} (${input.speciality}, ${input.email}) is waiting for approval.`;
  await createNotifications(admins.map((a) => ({ userId: a.id, kind: "SYSTEM" as const, title, body, link: "/admin#users" }))).catch(() => {});
  await Promise.all(admins.map((a) => sendEmail(a.email, `ShifaCare: ${title}`, body).catch(() => {})));
  return {
    status: "PENDING_APPROVAL",
    message: "Thanks! Your doctor account was created and is waiting for admin approval. You can sign in once it is approved.",
  };
}
