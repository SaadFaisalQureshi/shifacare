import { NextResponse } from "next/server";
import { z } from "zod";
import { handle } from "@/server/http";
import { markNotificationsRead } from "@/server/notify";
import { requireRole } from "@/server/session";

const Body = z.object({ ids: z.array(z.string().uuid()).max(200).optional() });

export const POST = handle(async (req: Request) => {
  const u = await requireRole("PATIENT", "RECEPTION", "DOCTOR", "ADMIN");
  const body = Body.parse(await req.json().catch(() => ({})));
  await markNotificationsRead(u.id, body.ids);
  return NextResponse.json({ ok: true });
});
