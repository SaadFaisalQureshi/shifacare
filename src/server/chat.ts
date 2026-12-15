import type { UIMessage } from "ai";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { chatArchive, chatMessages, proposals } from "@/db/schema";
import type { ChatArchiveSummary } from "@/lib/contracts";
import { ApiError } from "./http";
import { deriveArchiveTitle } from "./chat-title";

export async function loadChat(patientId: string): Promise<UIMessage[]> {
  const [row] = await db.select().from(chatMessages).where(eq(chatMessages.patientId, patientId)).limit(1);
  return Array.isArray(row?.messages) ? (row.messages as UIMessage[]) : [];
}

export async function saveChat(patientId: string, messages: UIMessage[]): Promise<void> {
  await db
    .insert(chatMessages)
    .values({ patientId, messages, updatedAt: new Date() })
    .onConflictDoUpdate({ target: chatMessages.patientId, set: { messages, updatedAt: new Date() } });
}

function toSummary(r: { id: string; title: string; messages: unknown; createdAt: Date }): ChatArchiveSummary {
  return {
    id: r.id,
    title: r.title,
    messageCount: Array.isArray(r.messages) ? r.messages.length : 0,
    createdAt: r.createdAt.toISOString(),
  };
}

/**
 * "New chat": moves the current conversation into chat_archive, clears the live chat and supersedes any PENDING
 * proposals. Returns null (and changes nothing) when the current chat is empty.
 */
export async function archiveChat(patientId: string): Promise<ChatArchiveSummary | null> {
  const messages = await loadChat(patientId);
  if (messages.length === 0) return null;
  const now = new Date();
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(chatArchive)
      .values({ patientId, title: deriveArchiveTitle(messages, now.toISOString()), messages, createdAt: now })
      .returning();
    await tx
      .insert(chatMessages)
      .values({ patientId, messages: [], updatedAt: now })
      .onConflictDoUpdate({ target: chatMessages.patientId, set: { messages: [], updatedAt: now } });
    await tx
      .update(proposals)
      .set({ status: "SUPERSEDED" })
      .where(and(eq(proposals.patientId, patientId), eq(proposals.status, "PENDING")));
    return toSummary(row);
  });
}

export async function listChatArchives(patientId: string): Promise<ChatArchiveSummary[]> {
  const rows = await db.select().from(chatArchive).where(eq(chatArchive.patientId, patientId)).orderBy(desc(chatArchive.createdAt)).limit(100);
  return rows.map(toSummary);
}

export async function getChatArchive(
  patientId: string,
  id: string,
): Promise<{ id: string; title: string; createdAt: string; messages: UIMessage[] }> {
  const [r] = await db
    .select()
    .from(chatArchive)
    .where(and(eq(chatArchive.id, id), eq(chatArchive.patientId, patientId)))
    .limit(1);
  if (!r) throw new ApiError(404, "Conversation not found");
  return { id: r.id, title: r.title, createdAt: r.createdAt.toISOString(), messages: Array.isArray(r.messages) ? (r.messages as UIMessage[]) : [] };
}
