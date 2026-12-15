import { NextResponse } from "next/server";
import { z } from "zod";
import { listAllAppointments } from "@/server/appointments";
import { ApiError, handle } from "@/server/http";
import { requireRole } from "@/server/session";

const Query = z.object({
  doctorId: z.enum(["nadia", "kashif", "amna"]).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  patientId: z.string().uuid().optional(),
});

export const GET = handle(async (req: Request) => {
  const user = await requireRole("RECEPTION", "ADMIN", "DOCTOR");
  const sp = new URL(req.url).searchParams;
  const q = Query.parse({
    doctorId: sp.get("doctorId") || undefined,
    date: sp.get("date") || undefined,
    patientId: sp.get("patientId") || undefined,
  });
  // Doctors only ever see their own schedule, whatever they ask for.
  if (user.role === "DOCTOR") {
    if (!user.doctorId) throw new ApiError(403, "Forbidden");
    q.doctorId = user.doctorId;
  }
  return NextResponse.json(await listAllAppointments(q));
});
