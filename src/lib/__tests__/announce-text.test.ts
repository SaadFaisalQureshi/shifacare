import { describe, expect, it } from "vitest";
import { buildAnnouncement, slotEn, slotRoman, slotUr } from "../announce-text";

describe("slot wording", () => {
  it("formats English, Urdu and Roman Urdu times", () => {
    expect(slotEn("2026-12-16", "17:00")).toBe("Wednesday 16 December at 5 PM");
    expect(slotEn("2026-12-17", "11:30")).toBe("Thursday 17 December at 11:30 AM");
    expect(slotUr("2026-12-16", "17:00")).toBe("بدھ 16 دسمبر، شام 5 بجے");
    expect(slotUr("2026-12-16", "14:30")).toBe("بدھ 16 دسمبر، دوپہر ڈھائی بجے");
    expect(slotRoman("2026-12-17", "11:30")).toBe("Jumeraat 17 December, subah saarhay 11 bajay");
  });
});

describe("buildAnnouncement", () => {
  const base = { doctorId: "kashif", date: "2026-12-16", time: "17:00" };

  it("tells the patient the booking succeeded in all three forms", () => {
    const a = buildAnnouncement({ ...base, kind: "BOOKED", audience: "patient" });
    expect(a.en).toBe("Your appointment with Dr. Kashif Mir is booked for Wednesday 16 December at 5 PM.");
    expect(a.ur).toContain("ڈاکٹر کاشف میر");
    expect(a.ur).toContain("بک ہو گئی ہے");
    expect(a.roman).toContain("book ho gayi hai");
  });

  it("explains why a booking failed", () => {
    const a = buildAnnouncement({ ...base, kind: "FAILED", audience: "patient", action: "BOOK", failCode: "SLOT_TAKEN" });
    expect(a.en).toBe("Sorry, the appointment could not be booked. That time is already taken.");
    expect(a.ur).toContain("بک نہیں ہو سکی");
    expect(a.roman).toContain("book nahi ho saki");
  });

  it("falls back to a generic reason for unknown failure codes", () => {
    const a = buildAnnouncement({ ...base, kind: "FAILED", audience: "patient", action: "RESCHEDULE", failCode: "WEIRD" });
    expect(a.en).toContain("could not be moved");
    expect(a.en).toContain("Please choose another time.");
  });

  it("names the patient for staff", () => {
    const a = buildAnnouncement({ ...base, kind: "CANCELLED", audience: "staff", patientName: "Hira Siddiqui" });
    expect(a.en).toBe("Cancelled. Hira Siddiqui with Dr. Kashif Mir, Wednesday 16 December at 5 PM.");
    expect(a.roman).toContain("Hira Siddiqui");
  });
});
