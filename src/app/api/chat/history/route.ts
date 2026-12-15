import { NextResponse } from "next/server";
import { archiveChat, listChatArchives } from "@/server/chat";
import { handle } from "@/server/http";
import { requireRole } from "@/server/session";

export const GET = handle(async () => {
  const u = await requireRole("PATIENT");
  return NextResponse.json(await listChatArchives(u.id));
});

/** "New chat": archive the current conversation, then clear it. */
export const POST = handle(async () => {
  const u = await requireRole("PATIENT");
  return NextResponse.json({ archived: await archiveChat(u.id) });
});
