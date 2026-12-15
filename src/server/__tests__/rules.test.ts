import { beforeAll, describe, expect, it } from "vitest";
import { computeNearestFreeSlots, isUniqueViolation } from "../slots";

beforeAll(() => {
  process.env.CLINIC_TODAY = "2026-12-15";
  process.env.CLINIC_TIME = "09:00";
});

const none = () => new Set<string>();

describe("computeNearestFreeSlots", () => {
  it("orders same day by distance from requested time", () => {
    // Nadia Thu 2026-12-17, 11:00 taken
    const r = computeNearestFreeSlots("nadia", "2026-12-17", "11:00", 3, (d) => new Set(d === "2026-12-17" ? ["11:00"] : []));
    expect(r.map((s) => s.time)).toEqual(["10:30", "11:30", "10:00"]);
    expect(r.every((s) => s.date === "2026-12-17")).toBe(true);
  });
  it("spills to next working days when the day is full", () => {
    const all = new Set(["10:00", "10:30", "11:00", "11:30", "12:00", "12:30"]);
    const r = computeNearestFreeSlots("nadia", "2026-12-18", "11:00", 2, (d) => (d === "2026-12-18" ? all : new Set()));
    // Fri full -> Sat/Sun closed -> Mon 21 Dec, nearest to the requested 11:00 first (ties earlier first)
    expect(r.map((s) => `${s.date} ${s.time}`)).toEqual(["2026-12-21 11:00", "2026-12-21 10:30"]);
  });
  it("skips days the doctor is off (Kashif Mon/Wed/Fri)", () => {
    const r = computeNearestFreeSlots("kashif", "2026-12-17", "16:00", 1, none); // Thu
    expect(r[0].date).toBe("2026-12-18");
  });
  it("never suggests past slots", () => {
    const r = computeNearestFreeSlots("nadia", "2026-12-10", "10:00", 1, none);
    expect(r[0].date).toBe("2026-12-15");
    expect(r[0].time).toBe("10:00");
  });
  it("respects limit and unknown doctor", () => {
    expect(computeNearestFreeSlots("nadia", "2026-12-16", "10:00", 5, none)).toHaveLength(5);
    expect(computeNearestFreeSlots("nobody", "2026-12-16", "10:00", 3, none)).toEqual([]);
  });
  it("labels like 'Fri 18 Dec, 11:30'", () => {
    const r = computeNearestFreeSlots("nadia", "2026-12-18", "11:30", 1, none);
    expect(r[0].label).toBe("Fri 18 Dec, 11:30");
  });
});

describe("isUniqueViolation", () => {
  it("detects 23505 directly and via cause", () => {
    expect(isUniqueViolation({ code: "23505" })).toBe(true);
    expect(isUniqueViolation(new Error("x", { cause: { code: "23505" } }))).toBe(true);
    expect(isUniqueViolation(new Error("x"))).toBe(false);
  });
});
