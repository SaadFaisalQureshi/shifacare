import { describe, expect, it } from "vitest";
import { canSeeHealth, editableFields, escapeLike, generateTempPassword, ProfilePatch, scopePatch } from "../patient-fields";

describe("scopePatch", () => {
  const patch = { phone: "0300", allergies: "Penicillin", name: "X Y" };
  it("reception may edit contact fields only", () => {
    const r = scopePatch("RECEPTION", patch);
    expect(r.allowed).toEqual({ phone: "0300", name: "X Y" });
    expect(r.rejected).toEqual(["allergies"]);
  });
  it("doctor may edit health fields only", () => {
    const r = scopePatch("DOCTOR", patch);
    expect(r.allowed).toEqual({ allergies: "Penicillin" });
    expect(r.rejected.sort()).toEqual(["name", "phone"]);
  });
  it("patient editing self may edit everything", () => {
    expect(scopePatch("PATIENT", patch, true).rejected).toEqual([]);
  });
  it("patient is not allowed to edit others", () => {
    expect(editableFields("PATIENT")).toEqual([]);
  });
});

describe("health visibility", () => {
  it("only doctors or self", () => {
    expect(canSeeHealth("DOCTOR")).toBe(true);
    expect(canSeeHealth("RECEPTION")).toBe(false);
    expect(canSeeHealth("ADMIN")).toBe(false);
    expect(canSeeHealth("PATIENT", true)).toBe(true);
  });
});

describe("ProfilePatch", () => {
  it("normalises blanks to null and rejects bad dates", () => {
    expect(ProfilePatch.parse({ phone: "  " }).phone).toBeNull();
    expect(() => ProfilePatch.parse({ dateOfBirth: "2020-02-31" })).toThrow();
    expect(ProfilePatch.parse({ dateOfBirth: "1990-04-12" }).dateOfBirth).toBe("1990-04-12");
  });
  it("strips unknown keys (cannot set role)", () => {
    expect(ProfilePatch.parse({ role: "ADMIN", phone: "1" })).toEqual({ phone: "1" });
  });
});

describe("helpers", () => {
  it("escapes LIKE wildcards", () => expect(escapeLike("50%_a")).toBe("50\\%\\_a"));
  it("temp passwords are strong enough and unique", () => {
    const a = generateTempPassword();
    expect(a).toMatch(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{10}$/);
    expect(generateTempPassword()).not.toBe(a);
  });
});
