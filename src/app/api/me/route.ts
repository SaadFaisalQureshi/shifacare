import { NextResponse } from "next/server";
import { clinicNow } from "@/lib/clinic";
import { handle } from "@/server/http";
import { getSessionUser } from "@/server/session";

export const GET = handle(async () => {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  return NextResponse.json({ user, clinicDate: clinicNow() });
});
