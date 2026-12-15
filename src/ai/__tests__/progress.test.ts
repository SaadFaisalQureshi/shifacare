import { describe, expect, it } from "vitest";
import { describeToolCall } from "../progress";

describe("describeToolCall", () => {
  it("availability", () =>
    expect(describeToolCall("get_available_slots", { doctorId: "nadia", date: "2026-12-18" })).toBe(
      "Checking Dr. Nadia's availability on Friday 18 December…",
    ));
  it("others", () => {
    expect(describeToolCall("get_my_appointments", {})).toBe("Looking up your appointments…");
    expect(describeToolCall("propose_change", { action: "BOOK" })).toBe("Preparing your confirmation…");
    expect(describeToolCall("list_doctors", undefined)).toBe("Checking which doctors are available…");
  });
  it("safe on partial/invalid input", () => {
    expect(describeToolCall("get_available_slots", undefined)).toBe("Checking the doctor's availability…");
    expect(describeToolCall("get_available_slots", { doctorId: 5, date: "garbage" })).toBe("Checking the doctor's availability…");
    expect(describeToolCall("get_available_slots", "x")).toContain("Checking");
    expect(describeToolCall("weird", null)).toBe("Working on it…");
  });
});
