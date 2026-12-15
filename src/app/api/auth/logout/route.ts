import { NextResponse } from "next/server";
import { handle } from "@/server/http";
import { logout } from "@/server/session";

export const POST = handle(async () => {
  await logout();
  return NextResponse.json({ ok: true });
});
