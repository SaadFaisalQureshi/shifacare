/** Pure helpers for chat archiving (no DB access, safe to unit test). */

interface MsgLike {
  role?: string;
  parts?: { type?: string; text?: string }[];
}

const MAX_TITLE = 60;

/** Title = first user message text collapsed + truncated to ~60 chars, else "Conversation <date>". */
export function deriveArchiveTitle(messages: unknown[], dateIso: string): string {
  for (const m of messages as MsgLike[]) {
    if (m?.role !== "user") continue;
    const text = (m.parts ?? [])
      .filter((p) => p?.type === "text" && typeof p.text === "string")
      .map((p) => p.text as string)
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
    if (text) return text.length > MAX_TITLE ? `${text.slice(0, MAX_TITLE - 1).trimEnd()}…` : text;
  }
  return `Conversation ${dateIso.slice(0, 10)}`;
}
