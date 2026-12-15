import { NextResponse } from "next/server";
import { listChangeLog } from "@/server/appointments";
import { ApiError, handle } from "@/server/http";
import { requireRole } from "@/server/session";

export const GET = handle(async () => {
  const user = await requireRole("RECEPTION", "ADMIN", "DOCTOR");
  if (user.role === "DOCTOR") {
    if (!user.doctorId) throw new ApiError(403, "Forbidden");
    return NextResponse.json(await listChangeLog(50, { doctorId: user.doctorId }));
  }
  return NextResponse.json(await listChangeLog(50));
});
