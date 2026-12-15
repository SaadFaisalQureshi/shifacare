import { NextResponse } from "next/server";
import { getPatientAppointments } from "@/server/appointments";
import { handle } from "@/server/http";
import { requireRole } from "@/server/session";

export const GET = handle(async () => {
  const user = await requireRole("PATIENT");
  return NextResponse.json(await getPatientAppointments(user.id));
});
