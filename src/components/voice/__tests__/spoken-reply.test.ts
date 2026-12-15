import type { UIMessage } from "ai";
import { describe, expect, it } from "vitest";
import { spokenReply } from "../voice-control";

const msg = (parts: unknown[]): UIMessage => ({ id: "m1", role: "assistant", parts }) as unknown as UIMessage;

describe("spokenReply", () => {
  it("reads the card summary and asks for a spoken yes/no (Roman Urdu)", () => {
    const m = msg([
      { type: "text", text: "Theek hai." },
      {
        type: "tool-propose_change",
        state: "output-available",
        output: { ok: true, card: { summary: "Book an appointment with Dr. Nadia Rehman on Thursday 17 December 2026 at 11:00?" } },
      },
    ]);
    const t = spokenReply(m, true);
    expect(t).toContain("Theek hai.");
    expect(t).toContain("Dr. Nadia Rehman");
    expect(t).toContain("haan bolein");
  });

  it("uses an English prompt and reads failure messages without a confirm prompt", () => {
    const ok = spokenReply(msg([{ type: "tool-propose_change", state: "output-available", output: { ok: true, card: { summary: "Cancel?" } } }]), false);
    expect(ok).toBe("Cancel? Say yes to confirm, or no to cancel.");
    const bad = spokenReply(
      msg([{ type: "tool-propose_change", state: "output-available", output: { ok: false, message: "That slot is taken." } }]),
      false,
    );
    expect(bad).toBe("That slot is taken.");
  });

  it("ignores tool calls still in progress", () => {
    expect(spokenReply(msg([{ type: "tool-propose_change", state: "input-available" }]), false)).toBe("");
  });
});
