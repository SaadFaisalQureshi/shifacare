import { NextResponse } from "next/server";
import { parseBody } from "@/server/body";
import { handle } from "@/server/http";
import { ProfilePatch } from "@/server/patient-fields";
import { getPatientDetail, updatePatient } from "@/server/patients";
import { listRecords } from "@/server/records";
import { requireRole } from "@/server/session";

export const GET = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireRole("RECEPTION", "ADMIN", "DOCTOR");
  const { id } = await ctx.params;
  const detail = await getPatientDetail(user.role, id);
  // Medical records are clinical data: doctors only.
  if (user.role === "DOCTOR") return NextResponse.json({ ...detail, records: await listRecords(user, detail.patient.id) });
  return NextResponse.json(detail);
});

export const PATCH = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireRole("RECEPTION", "ADMIN", "DOCTOR");
  const { id } = await ctx.params;
  const patch = await parseBody(req, ProfilePatch);
  return NextResponse.json(await updatePatient(user.role, id, patch));
});
