import { NextResponse } from "next/server";
import { getAdminStats } from "@/server/admin";
import { handle } from "@/server/http";
import { requireRole } from "@/server/session";

export const GET = handle(async () => {
  await requireRole("ADMIN");
  return NextResponse.json(await getAdminStats());
});
