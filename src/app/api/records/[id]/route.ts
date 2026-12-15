import { NextResponse } from "next/server";
import { parseBody } from "@/server/body";
import { handle } from "@/server/http";
import { deleteRecord, RecordPatch, updateRecord } from "@/server/records";
import { requireRole } from "@/server/session";

export const PATCH = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireRole("DOCTOR");
  const { id } = await ctx.params;
  const patch = await parseBody(req, RecordPatch);
  return NextResponse.json(await updateRecord(user, id, patch));
});

export const DELETE = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireRole("DOCTOR");
  const { id } = await ctx.params;
  return NextResponse.json(await deleteRecord(user, id));
});
