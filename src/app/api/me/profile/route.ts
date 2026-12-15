import { NextResponse } from "next/server";
import { parseBody } from "@/server/body";
import { handle } from "@/server/http";
import { ProfilePatch } from "@/server/patient-fields";
import { getOwnProfile, updateOwnProfile } from "@/server/patients";
import { requireRole } from "@/server/session";

export const GET = handle(async () => {
  const user = await requireRole("PATIENT");
  return NextResponse.json(await getOwnProfile(user.id));
});

export const PATCH = handle(async (req: Request) => {
  const user = await requireRole("PATIENT");
  const patch = await parseBody(req, ProfilePatch);
  return NextResponse.json(await updateOwnProfile(user.id, patch));
});
