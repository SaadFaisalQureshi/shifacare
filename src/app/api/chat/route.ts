import { handleChat, handleHistory } from "@/ai/chat-handler";
import { requireRole } from "@/server/session";
import type { SessionUser } from "@/lib/contracts";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

async function patient(): Promise<SessionUser | null> {
  try {
    return await requireRole("PATIENT");
  } catch {
    return null;
  }
}

export async function POST(req: Request) {
  const user = await patient();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  return handleChat(req, user);
}

export async function GET() {
  const user = await patient();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  return handleHistory(user);
}
