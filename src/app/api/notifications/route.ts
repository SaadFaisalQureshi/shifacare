import { NextResponse } from "next/server";
import { z } from "zod";
import { handle } from "@/server/http";
import { listNotifications } from "@/server/notify";
import { requireRole } from "@/server/session";

const Query = z.object({ limit: z.coerce.number().int().min(1).max(100).default(30) });

export const GET = handle(async (req: Request) => {
  const u = await requireRole("PATIENT", "RECEPTION", "DOCTOR", "ADMIN");
  const q = Query.parse({ limit: new URL(req.url).searchParams.get("limit") || undefined });
  return NextResponse.json(await listNotifications(u.id, q.limit));
});
