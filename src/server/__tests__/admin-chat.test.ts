import { describe, expect, it } from "vitest";
import { checkDoctorLink, checkSelfChange, CreateUserBody, UpdateUserBody } from "../admin-rules";
import { deriveArchiveTitle } from "../chat-title";

const user = (text: string) => ({ role: "user", parts: [{ type: "text", text }] });

describe("deriveArchiveTitle", () => {
  it("uses the first user message", () => {
    expect(deriveArchiveTitle([{ role: "assistant", parts: [{ type: "text", text: "hi" }] }, user("  Book  me\nwith Nadia ")], "2026-12-15T10:00:00Z")).toBe("Book me with Nadia");
  });
  it("truncates long text to about 60 chars", () => {
    const t = deriveArchiveTitle([user("a".repeat(200))], "2026-12-15T10:00:00Z");
    expect(t.length).toBeLessThanOrEqual(60);
    expect(t.endsWith("…")).toBe(true);
  });
  it("falls back to a dated title", () => {
    expect(deriveArchiveTitle([], "2026-12-15T10:00:00Z")).toBe("Conversation 2026-12-15");
    expect(deriveArchiveTitle([{ role: "user", parts: [{ type: "file" }] }], "2026-12-15T10:00:00Z")).toBe("Conversation 2026-12-15");
  });
});

describe("admin rules", () => {
  it("requires a valid doctorId only for DOCTOR", () => {
    expect(checkDoctorLink("DOCTOR", "nadia")).toBeNull();
    expect(checkDoctorLink("DOCTOR", "bogus")).not.toBeNull();
    expect(checkDoctorLink("DOCTOR", null)).not.toBeNull();
    expect(checkDoctorLink("PATIENT", null)).toBeNull();
    expect(checkDoctorLink("PATIENT", "nadia")).not.toBeNull();
  });
  it("blocks self deactivate and self role change", () => {
    const cur = { role: "ADMIN", active: true };
    expect(checkSelfChange(true, cur, { active: false })).not.toBeNull();
    expect(checkSelfChange(true, cur, { role: "PATIENT" })).not.toBeNull();
    expect(checkSelfChange(true, cur, { role: "ADMIN", name: "x" })).toBeNull();
    expect(checkSelfChange(false, cur, { active: false })).toBeNull();
  });
  it("validates bodies", () => {
    expect(CreateUserBody.parse({ name: "A", email: " A@B.COM ", role: "PATIENT", password: "12345678" }).email).toBe("a@b.com");
    expect(CreateUserBody.safeParse({ name: "A", email: "a@b.com", role: "PATIENT", password: "short" }).success).toBe(false);
    expect(CreateUserBody.safeParse({ name: "A", email: "a@b.com", role: "BOSS", password: "12345678" }).success).toBe(false);
    expect(UpdateUserBody.safeParse({ password: "short" }).success).toBe(false);
    expect(UpdateUserBody.safeParse({ doctorId: null, active: false }).success).toBe(true);
  });
});
