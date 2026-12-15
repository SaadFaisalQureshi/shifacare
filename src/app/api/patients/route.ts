import { NextResponse } from "next/server";
import { z } from "zod";
import { parseBody } from "@/server/body";
import { handle } from "@/server/http";
import { ProfilePatch } from "@/server/patient-fields";
import { registerPatient, searchPatients } from "@/server/patients";
import { requireRole } from "@/server/session";

const Register = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email().max(200),
  phone: ProfilePatch.shape.phone,
  dateOfBirth: ProfilePatch.shape.dateOfBirth,
  gender: ProfilePatch.shape.gender,
  emergencyContact: ProfilePatch.shape.emergencyContact,
});

export const GET = handle(async (req: Request) => {
  const user = await requireRole("RECEPTION", "ADMIN", "DOCTOR");
  const q = new URL(req.url).searchParams.get("q") ?? "";
  return NextResponse.json(await searchPatients(user.role, q.slice(0, 100)));
});

export const POST = handle(async (req: Request) => {
  await requireRole("RECEPTION", "ADMIN");
  const body = await parseBody(req, Register);
  return NextResponse.json(await registerPatient(body), { status: 201 });
});
