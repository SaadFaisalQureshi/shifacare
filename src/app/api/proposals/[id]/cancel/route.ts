import { NextResponse } from "next/server";
import { cancelProposal } from "@/server/appointments";
import { handle } from "@/server/http";
import { requireRole } from "@/server/session";

export const POST = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireRole("PATIENT");
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  return NextResponse.json(await cancelProposal(user.id, id));
});
