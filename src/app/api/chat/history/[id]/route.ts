import { NextResponse } from "next/server";
import { z } from "zod";
import { getChatArchive } from "@/server/chat";
import { ApiError, handle } from "@/server/http";
import { requireRole } from "@/server/session";

export const GET = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const u = await requireRole("PATIENT");
  const { id } = await ctx.params;
  if (!z.string().uuid().safeParse(id).success) throw new ApiError(404, "Conversation not found");
  return NextResponse.json(await getChatArchive(u.id, id));
});
