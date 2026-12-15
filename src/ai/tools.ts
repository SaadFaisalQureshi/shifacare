import { tool } from "ai";
import { z } from "zod";
import { DOCTORS } from "@/lib/clinic";
import { formatAppointmentLine, formatEvent } from "./history-format";
import { getPatientHistory } from "@/server/ai-history";
import {
  getAvailability,
  getPatientAppointments,
  listDoctors,
  proposeChange,
} from "@/server/appointments";

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const uuidSchema = z.string().uuid();
const doctorIdSchema = z.enum(DOCTORS.map((d) => d.id) as [string, ...string[]]);

/**
 * Tools bound to the SESSION patient. The model never supplies a patient id and no tool commits a change.
 */
export function createTools(patientId: string) {
  return {
    list_doctors: tool({
      description: "List the clinic's doctors with speciality and working days/hours.",
      inputSchema: z.object({}),
      execute: async () => listDoctors(),
    }),
    get_available_slots: tool({
      description:
        "Get free and booked 30-minute slots for a doctor on a date. Returns suggestions of real free slots if the day is closed/off.",
      inputSchema: z.object({
        doctorId: doctorIdSchema.describe("Doctor id"),
        date: dateSchema.describe("ISO date YYYY-MM-DD taken from the calendar table"),
      }),
      execute: async ({ doctorId, date }) => getAvailability(doctorId as never, date),
    }),
    get_my_appointments: tool({
      description: "Get the current patient's own appointments (upcoming booked first). Includes appointment ids.",
      inputSchema: z.object({}),
      execute: async () => getPatientAppointments(patientId),
    }),
    get_my_history: tool({
      description:
        "Get this patient's own past booking log: past, cancelled, completed and no-show appointments plus the change log (booked/rescheduled/cancelled events), newest first. Use for 'which doctor did I see last time', 'what did I cancel', etc.",
      inputSchema: z.object({ limit: z.number().int().min(1).max(30).optional().describe("Max entries, default 15") }),
      execute: async ({ limit }) => {
        const n = limit ?? 15;
        const h = await getPatientHistory(patientId, n);
        return {
          appointments: h.appointments.slice(0, n).map(formatAppointmentLine),
          events: h.events.slice(0, n).map(formatEvent),
        };
      },
    }),
    propose_change: tool({
      description:
        "Propose booking, rescheduling or cancelling. This does NOT change anything: it validates and shows the patient a Confirm/Cancel card. RESCHEDULE/CANCEL need appointmentId from get_my_appointments.",
      inputSchema: z.object({
        action: z.enum(["BOOK", "RESCHEDULE", "CANCEL"]),
        appointmentId: uuidSchema.optional().describe("Required for RESCHEDULE and CANCEL"),
        doctorId: doctorIdSchema.optional().describe("Required for BOOK"),
        date: dateSchema.optional().describe("ISO date YYYY-MM-DD"),
        time: timeSchema.optional().describe("24h HH:MM"),
        reason: z.string().max(200).optional(),
      }),
      execute: async (input) => {
        const args = { ...input } as typeof input;
        // "Same time": a reschedule without a time keeps the existing appointment's time.
        if (args.action === "RESCHEDULE" && args.appointmentId && !args.time) {
          const mine = await getPatientAppointments(patientId);
          const cur = mine.find((a) => a.id === args.appointmentId);
          if (cur) args.time = cur.time;
        }
        return proposeChange(patientId, args as never);
      },
    }),
  };
}
