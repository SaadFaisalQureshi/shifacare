import { describe, it, expect } from "vitest";
import { checkSlotRules, upcomingCalendar, formatSlotLong, slotTimes, getDoctor, addDays } from "../clinic";

describe("clinic rules (CLINIC_TODAY=2026-12-15)", () => {
  it("maps relative days correctly", () => {
    const cal = upcomingCalendar(14);
    expect(cal[1].label).toContain("Wednesday 16 December 2026");
    expect(cal[1].label).toContain("kal");
    expect(cal[2].label).toContain("Thursday 17 December 2026");
    expect(cal[2].label).toContain("parson");
    expect(cal[3].label).toContain("Friday 18 December 2026");
    expect(cal[4].open).toBe(false); // Sat 19
    expect(cal[6].label).toContain("Monday 21 December 2026");
    expect(cal[7].label).toContain("next Tuesday");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
  it("formats full dates", () => {
    expect(formatSlotLong("2026-12-18", "11:00")).toBe("Friday 18 December 2026 at 11:00");
  });
  it("slot lists respect last slot = close - 30", () => {
    expect(slotTimes(getDoctor("nadia")!)).toEqual(["10:00", "10:30", "11:00", "11:30", "12:00", "12:30"]);
    expect(slotTimes(getDoctor("kashif")!).at(-1)).toBe("17:30");
  });
  it("validates rules", () => {
    expect(checkSlotRules("nadia", "2026-12-18", "11:00")).toBeNull();
    expect(checkSlotRules("nadia", "2026-12-19", "11:00")?.issue).toBe("CLINIC_CLOSED");
    expect(checkSlotRules("kashif", "2026-12-22", "16:00")?.issue).toBe("DOCTOR_OFF");
    expect(checkSlotRules("nadia", "2026-12-18", "13:00")?.issue).toBe("OUTSIDE_HOURS");
    expect(checkSlotRules("nadia", "2026-12-18", "11:15")?.issue).toBe("NOT_ON_SLOT");
    expect(checkSlotRules("nadia", "2026-12-14", "11:00")?.issue).toBe("IN_PAST");
    expect(checkSlotRules("amna", "2026-12-17", "11:00")).toBeNull();
  });
});
