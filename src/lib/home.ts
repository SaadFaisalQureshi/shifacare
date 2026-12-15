import type { Role } from "@/lib/contracts";

/** The page each role lands on after sign-in. */
export function homeFor(role: Role): string {
  switch (role) {
    case "PATIENT":
      return "/patient";
    case "DOCTOR":
      return "/doctor";
    case "ADMIN":
      return "/admin";
    default:
      return "/reception";
  }
}
