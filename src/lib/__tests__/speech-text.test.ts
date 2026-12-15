import { describe, expect, it } from "vitest";
import { normalizeForSpeech, scoreVoiceName, splitClauses } from "../speech-text";

describe("speech-text", () => {
  it("expands times, dates and Dr.", () => {
    expect(normalizeForSpeech("Dr. Ali at 16:00 on 2026-12-18")).toBe("Doctor Ali at 4 PM on 18 December");
    expect(normalizeForSpeech("17:30", "roman")).toBe("shaam 5:30 baje");
  });
  it("strips markdown, emoji and urls", () => {
    expect(normalizeForSpeech("**Booked** ✅ see https://x.co/a - ok")).toBe("Booked see - ok");
  });
  it("splits sentences", () => {
    expect(splitClauses("Hello there. How are you?")).toEqual(["Hello there.", "How are you?"]);
  });
  it("ranks natural voices above robotic ones", () => {
    expect(scoreVoiceName("Microsoft Uzma Online (Natural) - Urdu (Pakistan)")).toBeGreaterThan(scoreVoiceName("Microsoft Zira Desktop"));
  });
});
