import { NextResponse } from "next/server";
import { parseBody } from "@/server/body";
import { handle } from "@/server/http";
import { createRecord, listRecords, RecordCreate } from "@/server/records";
import { requireRole } from "@/server/session";

export const GET = handle(async (req: Request) => {
  const user = await requireRole("PATIENT", "DOCTOR");
  const patientId = new URL(req.url).searchParams.get("patientId") ?? undefined;
  return NextResponse.json(await listRecords(user, patientId));
});

export const POST = handle(async (req: Request) => {
  const user = await requireRole("DOCTOR");
  const body = await parseBody(req, RecordCreate);
  return NextResponse.json(await createRecord(user, body), { status: 201 });
});
