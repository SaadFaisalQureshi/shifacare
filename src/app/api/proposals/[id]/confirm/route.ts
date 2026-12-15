import { NextResponse } from "next/server";
import { confirmProposal } from "@/server/appointments";
import { handle } from "@/server/http";
import { requireRole } from "@/server/session";

export const POST = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireRole("PATIENT");
  const { id } = await ctx.params;
  const result = await confirmProposal(user.id, id);
  return NextResponse.json(result, { status: result.ok ? 200 : result.code === "NOT_FOUND" ? 404 : 409 });
});
