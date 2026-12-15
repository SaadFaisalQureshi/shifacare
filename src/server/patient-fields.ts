/** Pure helpers for patient profile field scoping (no DB). */
import { randomInt } from "node:crypto";
import { z } from "zod";
import { isValidDate } from "@/lib/clinic";
import type { Role } from "@/lib/contracts";

export const CONTACT_FIELDS = ["name", "phone", "dateOfBirth", "gender", "emergencyContact"] as const;
export const HEALTH_FIELDS = ["bloodGroup", "allergies", "conditions", "medications"] as const;
export type ContactField = (typeof CONTACT_FIELDS)[number];
export type HealthField = (typeof HEALTH_FIELDS)[number];

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? null : v))
    .nullable();

const dob = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .refine((v) => v === null || isValidDate(v), "dateOfBirth must be a valid YYYY-MM-DD date");

/** Every editable profile field, all optional (partial update). Unknown keys are stripped. */
export const ProfilePatch = z.object({
  name: z.string().trim().min(2).max(100),
  phone: text(40),
  dateOfBirth: dob,
  gender: text(30),
  emergencyContact: text(200),
  bloodGroup: text(10),
  allergies: text(500),
  conditions: text(500),
  medications: text(500),
}).partial();
export type ProfilePatchInput = z.infer<typeof ProfilePatch>;

/** Which fields each role may edit on a patient record. */
export function editableFields(role: Role, self = false): readonly string[] {
  if (self) return [...CONTACT_FIELDS, ...HEALTH_FIELDS];
  if (role === "RECEPTION" || role === "ADMIN") return CONTACT_FIELDS;
  if (role === "DOCTOR") return HEALTH_FIELDS;
  return [];
}

/** Splits a patch into what the role may write and the keys it may not. */
export function scopePatch(role: Role, patch: ProfilePatchInput, self = false): { allowed: Record<string, string | null>; rejected: string[] } {
  const ok = new Set(editableFields(role, self));
  const allowed: Record<string, string | null> = {};
  const rejected: string[] = [];
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) continue;
    if (ok.has(k)) allowed[k] = v as string | null;
    else rejected.push(k);
  }
  return { allowed, rejected };
}

/** Health data is visible to the patient themself and doctors only. */
export const canSeeHealth = (role: Role, self = false) => self || role === "DOCTOR";

/** Escapes LIKE wildcards in user search text. */
export const escapeLike = (q: string) => q.replace(/[\\%_]/g, (c) => `\\${c}`);

const ALPHABET = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
/** Readable temporary password (no look-alike characters), always has a digit, upper and lower case. */
export function generateTempPassword(length = 10): string {
  let out = "";
  for (let i = 0; i < length; i++) out += ALPHABET[randomInt(ALPHABET.length)];
  return `${out.slice(0, length - 3)}A${randomInt(2, 10)}z`;
}
