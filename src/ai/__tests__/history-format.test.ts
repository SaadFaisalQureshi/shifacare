import { describe, expect, it } from "vitest";
import { buildPatientContext, formatEvent, gistOfMessages } from "../history-format";

describe("history formatting", () => {
  it("formats a reschedule event", () => {
    const s = formatEvent({ at: "2026-12-10T08:00:00Z", action: "RESCHEDULED", doctorName: "Dr. Nadia", oldDate: "2026-12-18", oldTime: "11:00", newDate: "2026-12-21", newTime: "11:00", by: "Bilal" });
    expect(s).toBe("RESCHEDULED Dr. Nadia 2026-12-18 11:00 -> 2026-12-21 11:00 (by Bilal, logged 2026-12-10)");
  });
  it("gist keeps only user/assistant text and truncates", () => {
    const msgs = [
      { id: "1", role: "user", parts: [{ type: "text", text: "kal 4 baje" }] },
      { id: "2", role: "assistant", parts: [{ type: "tool-x", state: "output-available" }, { type: "text", text: "x".repeat(900) }] },
    ];
    const g = gistOfMessages(msgs);
    expect(g.length).toBeLessThanOrEqual(600);
    expect(g.startsWith("...")).toBe(true);
    expect(gistOfMessages(msgs.slice(0, 1))).toBe("P: kal 4 baje");
    expect(gistOfMessages("nope")).toBe("");
  });
  it("builds a lean context with 5 events and 3 gists", () => {
    const ev = Array.from({ length: 8 }, (_, i) => ({ at: `2026-12-0${i + 1}T00:00:00Z`, action: "BOOKED", doctorName: "Dr. Amna", newDate: "2026-12-20", newTime: "10:00", by: "me" }));
    const ctx = buildPatientContext({ upcomingCount: 2, events: ev, chatGists: [1, 2, 3, 4].map((i) => ({ title: "t", createdAt: "2026-12-01T00:00:00Z", gist: `g${i}` })) });
    expect(ctx).toContain("Upcoming booked appointments: 2");
    expect(ctx.match(/- BOOKED/g)).toHaveLength(5);
    expect(ctx).not.toContain("g4");
  });
});
