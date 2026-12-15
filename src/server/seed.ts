import bcrypt from "bcryptjs";
import { db } from "@/db";
import { appointments, changeLog, chatMessages, proposals, users } from "@/db/schema";

export const DEMO_PASSWORD = "Demo123!";

const DEMO_USERS = [
  { email: "reception@shifacare.example", name: "Reception", role: "RECEPTION" as const, doctorId: null },
  { email: "bilal@shifacare.example", name: "Bilal Hassan", role: "PATIENT" as const, doctorId: null },
  { email: "usama@shifacare.example", name: "Usama Tariq", role: "PATIENT" as const, doctorId: null },
  { email: "rabia@shifacare.example", name: "Rabia Anwar", role: "PATIENT" as const, doctorId: null },
  { email: "hira@shifacare.example", name: "Hira Siddiqui", role: "PATIENT" as const, doctorId: null },
  { email: "nadia@shifacare.example", name: "Dr. Nadia Rehman", role: "DOCTOR" as const, doctorId: "nadia" },
  { email: "kashif@shifacare.example", name: "Dr. Kashif Mir", role: "DOCTOR" as const, doctorId: "kashif" },
  { email: "amna@shifacare.example", name: "Dr. Amna Farooq", role: "DOCTOR" as const, doctorId: "amna" },
];

// Fixed dates: seeding never depends on the wall clock.
const SEED_APPOINTMENTS = [
  { email: "bilal@shifacare.example", doctorId: "nadia", date: "2026-12-17", time: "11:00", forWhom: null },
  { email: "usama@shifacare.example", doctorId: "kashif", date: "2026-12-16", time: "16:00", forWhom: null },
  { email: "rabia@shifacare.example", doctorId: "amna", date: "2026-12-17", time: "11:00", forWhom: "her child" },
];

let cachedHash: string | null = null;
async function demoHash() {
  return (cachedHash ??= await bcrypt.hash(DEMO_PASSWORD, 10));
}

/** Idempotent: upserts users, then wipes appointment data and re-inserts the 3 seed appointments. */
export async function seedDemoData(): Promise<void> {
  const passwordHash = await demoHash();
  for (const u of DEMO_USERS) {
    await db
      .insert(users)
      .values({ ...u, passwordHash })
      .onConflictDoUpdate({
        target: users.email,
        set: { name: u.name, role: u.role, doctorId: u.doctorId, passwordHash },
      });
  }
  const all = await db.select({ id: users.id, email: users.email, name: users.name }).from(users);
  const byEmail = new Map(all.map((u) => [u.email, u]));

  await db.transaction(async (tx) => {
    await tx.delete(changeLog);
    await tx.delete(chatMessages);
    await tx.delete(proposals);
    await tx.delete(appointments);
    for (const a of SEED_APPOINTMENTS) {
      const patient = byEmail.get(a.email)!;
      const [row] = await tx
        .insert(appointments)
        .values({ patientId: patient.id, doctorId: a.doctorId, date: a.date, time: a.time, status: "BOOKED", forWhom: a.forWhom })
        .returning({ id: appointments.id });
      await tx.insert(changeLog).values({
        appointmentId: row.id,
        action: "SEEDED",
        newDate: a.date,
        newTime: a.time,
        byUserId: null,
        byLabel: "System (seed)",
      });
    }
  });
}
