import { formatDateLong, getDoctor, isValidDate } from "@/lib/clinic";

function asRecord(input: unknown): Record<string, unknown> {
  return input && typeof input === "object" ? (input as Record<string, unknown>) : {};
}

function str(v: unknown): string | undefined {
  return typeof v === "string" && v.length > 0 ? v : undefined;
}

/** Friendly loading text for a tool call. Safe for partial / invalid input. Shown while a tool part is input-available. */
export function describeToolCall(toolName: string, input: unknown): string {
  const i = asRecord(input);
  const doctorId = str(i.doctorId);
  const date = str(i.date);
  const doctor = doctorId ? getDoctor(doctorId) : undefined;
  const dateText = date && isValidDate(date) ? formatDateLong(date).replace(/ \d{4}$/, "") : undefined;
  switch (toolName) {
    case "get_available_slots": {
      const who = doctor ? `${doctor.shortName}'s` : "the doctor's";
      return `Checking ${who} availability${dateText ? ` on ${dateText}` : ""}…`;
    }
    case "get_my_appointments":
      return "Looking up your appointments…";
    case "propose_change":
      return "Preparing your confirmation…";
    case "list_doctors":
      return "Checking which doctors are available…";
    default:
      return "Working on it…";
  }
}
