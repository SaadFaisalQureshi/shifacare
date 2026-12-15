import { NextResponse } from "next/server";
import { listChangeLog } from "@/server/appointments";
import { handle } from "@/server/http";
import { requireRole } from "@/server/session";

export const GET = handle(async () => {
  await requireRole("RECEPTION");
  return NextResponse.json(await listChangeLog(50));
});
