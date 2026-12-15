import { NextResponse } from "next/server";
import { z } from "zod";
import { parseBody } from "@/server/body";
import { directBook } from "@/server/booking";
import { handle } from "@/server/http";
import { requireRole } from "@/server/session";

const Body = z.object({
  patientId: z.string().uuid().optional(),
  doctorId: z.string().min(1).max(20),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  reason: z.string().trim().max(500).nullish(),
  forWhom: z.string().trim().max(100).nullish(),
});

export const POST = handle(async (req: Request) => {
  const user = await requireRole("PATIENT", "RECEPTION", "DOCTOR", "ADMIN");
  const body = await parseBody(req, Body);
  return NextResponse.json(await directBook(user, body));
});
