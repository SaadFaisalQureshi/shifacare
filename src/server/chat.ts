import type { UIMessage } from "ai";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { chatMessages } from "@/db/schema";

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
