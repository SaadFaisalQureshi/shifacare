import { NextResponse } from "next/server";
import { z } from "zod";
import { getAvailability } from "@/server/appointments";
import { handle } from "@/server/http";
import { requireRole } from "@/server/session";

const Query = z.object({ doctorId: z.string().min(1).max(20), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) });

export const GET = handle(async (req: Request) => {
  await requireRole("PATIENT", "RECEPTION", "DOCTOR", "ADMIN");
  const sp = new URL(req.url).searchParams;
  const q = Query.parse({ doctorId: sp.get("doctorId") ?? "", date: sp.get("date") ?? "" });
  return NextResponse.json(await getAvailability(q.doctorId, q.date));
});
