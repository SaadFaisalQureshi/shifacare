import { NextResponse } from "next/server";
import { z } from "zod";
import { parseBody } from "@/server/body";
import { setAppointmentStatus } from "@/server/booking";
import { handle } from "@/server/http";
import { requireRole } from "@/server/session";

const Body = z.object({ status: z.enum(["CANCELLED", "COMPLETED", "NO_SHOW"]) });

export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireRole("PATIENT", "RECEPTION", "DOCTOR", "ADMIN");
  const { id } = await ctx.params;
  const { status } = await parseBody(req, Body);
  return NextResponse.json(await setAppointmentStatus(user, id, status));
});
