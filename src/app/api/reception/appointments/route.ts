import { NextResponse } from "next/server";
import { z } from "zod";
import { listAllAppointments } from "@/server/appointments";
import { handle } from "@/server/http";
import { requireRole } from "@/server/session";

const Query = z.object({
  doctorId: z.enum(["nadia", "kashif", "amna"]).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export const GET = handle(async (req: Request) => {
  await requireRole("RECEPTION");
  const sp = new URL(req.url).searchParams;
  const q = Query.parse({ doctorId: sp.get("doctorId") || undefined, date: sp.get("date") || undefined });
  return NextResponse.json(await listAllAppointments(q));
});
