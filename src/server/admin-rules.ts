import { z } from "zod";
import { DOCTORS } from "@/lib/clinic";

/** Pure validation rules for admin user management (no DB access). */

const DOCTOR_IDS = DOCTORS.map((d) => d.id) as string[];
const RoleEnum = z.enum(["PATIENT", "RECEPTION", "DOCTOR", "ADMIN"]);

export const CreateUserBody = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().toLowerCase().email().max(200),
  role: RoleEnum,
  doctorId: z.string().nullish(),
  password: z.string().min(8).max(200),
  phone: z.string().trim().max(40).nullish(),
});

export const UpdateUserBody = z
  .object({
    name: z.string().trim().min(1).max(120),
    role: RoleEnum,
    doctorId: z.string().nullable(),
    active: z.boolean(),
    phone: z.string().trim().max(40).nullable(),
    password: z.string().min(8).max(200),
  })
  .partial();

export type UpdateUserInput = z.infer<typeof UpdateUserBody>;

/** Returns an error message, or null when doctorId is consistent with the role. */
export function checkDoctorLink(role: string, doctorId: string | null | undefined): string | null {
  if (role === "DOCTOR") {
    if (!doctorId || !DOCTOR_IDS.includes(doctorId)) return `doctorId must be one of: ${DOCTOR_IDS.join(", ")}`;
    return null;
  }
  if (doctorId) return "doctorId is only allowed for the DOCTOR role";
  return null;
}

/** Returns an error message when an admin tries to lock themself out, else null. */
export function checkSelfChange(
  isSelf: boolean,
  current: { role: string; active: boolean },
  patch: UpdateUserInput,
): string | null {
  if (!isSelf) return null;
  if (patch.active === false && current.active) return "You cannot deactivate your own account";
  if (patch.role !== undefined && patch.role !== current.role) return "You cannot change your own role";
  return null;
}
