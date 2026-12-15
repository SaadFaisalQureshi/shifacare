import { NextResponse } from "next/server";
import { resetDemoData } from "@/server/appointments";
import { handle } from "@/server/http";
import { requireRole } from "@/server/session";

export const POST = handle(async () => {
  await requireRole("RECEPTION", "ADMIN");
  await resetDemoData();
  return NextResponse.json({ ok: true });
});
