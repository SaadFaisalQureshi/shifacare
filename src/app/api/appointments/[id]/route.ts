import { NextResponse } from "next/server";
import { z } from "zod";
import { parseBody } from "@/server/body";
import { directReschedule } from "@/server/booking";
import { handle } from "@/server/http";
import { requireRole } from "@/server/session";

const Body = z.object({
  doctorId: z.string().min(1).max(20).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{2}:\d{2}$/),
});

export const PATCH = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireRole("PATIENT", "RECEPTION", "DOCTOR", "ADMIN");
  const { id } = await ctx.params;
  const body = await parseBody(req, Body);
  return NextResponse.json(await directReschedule(user, id, body));
});
