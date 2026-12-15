import { NextResponse } from "next/server";
import { z } from "zod";
import { updateUser } from "@/server/admin";
import { UpdateUserBody } from "@/server/admin-rules";
import { ApiError, handle } from "@/server/http";
import { requireRole } from "@/server/session";

export const PATCH = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const admin = await requireRole("ADMIN");
  const { id } = await ctx.params;
  if (!z.string().uuid().safeParse(id).success) throw new ApiError(404, "User not found");
  const body = UpdateUserBody.parse(await req.json().catch(() => ({})));
  return NextResponse.json(await updateUser(admin.id, id, body));
});
