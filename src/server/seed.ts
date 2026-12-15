import bcrypt from "bcryptjs";
import { db } from "@/db";
import { appointments, changeLog, chatArchive, chatMessages, medicalRecords, notifications, proposals, users } from "@/db/schema";

export const DEMO_PASSWORD = "Demo123!";

interface DemoUser {
  email: string;
  name: string;
  role: "PATIENT" | "RECEPTION" | "DOCTOR" | "ADMIN";
  doctorId: string | null;
  phone?: string;
  dateOfBirth?: string;
  gender?: string;
  bloodGroup?: string;
  allergies?: string;
  conditions?: string;
  medications?: string;
  emergencyContact?: string;
}

const DEMO_USERS: DemoUser[] = [
  { email: "reception@shifacare.example", name: "Reception", role: "RECEPTION", doctorId: null },
  { email: "admin@shifacare.example", name: "Clinic Admin", role: "ADMIN", doctorId: null },
  {
    email: "bilal@shifacare.example",
    name: "Bilal Hassan",
    role: "PATIENT",
    doctorId: null,
    phone: "0300-1234567",
    dateOfBirth: "1990-04-12",
    gender: "Male",
    bloodGroup: "B+",
    allergies: "Penicillin",
    conditions: "Mild hypertension",
    medications: "Amlodipine 5mg once daily",
    emergencyContact: "Sana Hassan (wife) - 0300-7654321",
  },
  {
    email: "usama@shifacare.example",
    name: "Usama Tariq",
    role: "PATIENT",
    doctorId: null,
    phone: "0321-5550142",
    dateOfBirth: "1985-09-30",
    gender: "Male",
    bloodGroup: "O+",
    allergies: "None known",
    conditions: "Seasonal asthma",
    medications: "Salbutamol inhaler as needed",
    emergencyContact: "Tariq Mehmood (father) - 0333-4412290",
  },
  {
    email: "rabia@shifacare.example",
    name: "Rabia Anwar",
    role: "PATIENT",
    doctorId: null,
    phone: "0345-9087761",
    dateOfBirth: "1992-01-22",
    gender: "Female",
    bloodGroup: "A+",
    allergies: "Dust, pollen",
    conditions: "None",
    medications: "None",
    emergencyContact: "Imran Anwar (husband) - 0345-1120098",
  },
  {
    email: "hira@shifacare.example",
    name: "Hira Siddiqui",
    role: "PATIENT",
    doctorId: null,
    phone: "0312-7781034",
    dateOfBirth: "1998-07-05",
    gender: "Female",
    bloodGroup: "AB+",
    allergies: "Sulfa drugs",
    conditions: "Migraine",
    medications: "Sumatriptan 50mg when needed",
    emergencyContact: "Farah Siddiqui (mother) - 0312-9981120",
  },
  { email: "nadia@shifacare.example", name: "Dr. Nadia Rehman", role: "DOCTOR", doctorId: "nadia" },
  { email: "kashif@shifacare.example", name: "Dr. Kashif Mir", role: "DOCTOR", doctorId: "kashif" },
  { email: "amna@shifacare.example", name: "Dr. Amna Farooq", role: "DOCTOR", doctorId: "amna" },
];

// Fixed dates: seeding never depends on the wall clock.
const SEED_APPOINTMENTS = [
  { email: "bilal@shifacare.example", doctorId: "nadia", date: "2026-12-17", time: "11:00", forWhom: null },
  { email: "usama@shifacare.example", doctorId: "kashif", date: "2026-12-16", time: "16:00", forWhom: null },
  { email: "rabia@shifacare.example", doctorId: "amna", date: "2026-12-17", time: "11:00", forWhom: "her child" },
];

// Past visits (all on real doctor working days/slots, before clinic today 2026-12-15).
const PAST_VISITS = [
  {
    email: "bilal@shifacare.example", doctorId: "nadia", date: "2026-12-08", time: "10:30", status: "COMPLETED" as const, forWhom: null,
    record: { complaint: "Headache and dizziness for three days", diagnosis: "Tension headache; BP 138/88", notes: "Advised hydration, regular sleep and salt reduction. Continue Amlodipine.", prescription: "Paracetamol 500mg SOS (max 3/day)", followUp: "Review in 2 weeks with BP log" },
  },
  {
    email: "bilal@shifacare.example", doctorId: "kashif", date: "2026-12-02", time: "15:30", status: "COMPLETED" as const, forWhom: null,
    record: { complaint: "Sensitivity in lower right molar", diagnosis: "Early caries on tooth 46", notes: "Composite filling done under local anaesthesia. No penicillin-class antibiotics used (allergy).", prescription: "Sensodyne toothpaste twice daily", followUp: "Check-up in 6 months" },
  },
  {
    email: "usama@shifacare.example", doctorId: "nadia", date: "2026-12-10", time: "11:00", status: "COMPLETED" as const, forWhom: null,
    record: { complaint: "Wheeze and night cough", diagnosis: "Mild asthma flare, viral trigger", notes: "Chest clear after inhaler. Avoid cold air and dust.", prescription: "Salbutamol inhaler 2 puffs SOS; Montelukast 10mg at night x 14 days", followUp: "Return if symptoms persist beyond 1 week" },
  },
  {
    email: "rabia@shifacare.example", doctorId: "amna", date: "2026-12-10", time: "11:30", status: "COMPLETED" as const, forWhom: "her child",
    record: { complaint: "Child (age 4) fever and sore throat for 2 days", diagnosis: "Acute tonsillitis", notes: "Throat congested, no rash. Weight 16 kg. Plenty of fluids and rest.", prescription: "Paracetamol syrup 5ml every 6 hours; Amoxicillin syrup 5 days", followUp: "Review in 5 days if fever persists" },
  },
  {
    email: "hira@shifacare.example", doctorId: "nadia", date: "2026-12-04", time: "12:00", status: "COMPLETED" as const, forWhom: null,
    record: { complaint: "Recurring migraine, two episodes this week", diagnosis: "Migraine without aura", notes: "Triggers: screen time and skipped meals. Avoid sulfa-containing drugs (allergy).", prescription: "Sumatriptan 50mg at onset, may repeat after 2 hours (max 2)", followUp: "Headache diary; review in 4 weeks" },
  },
  { email: "usama@shifacare.example", doctorId: "kashif", date: "2026-12-11", time: "15:00", status: "NO_SHOW" as const, forWhom: null, record: null },
];

let cachedHash: string | null = null;
async function demoHash() {
  return (cachedHash ??= await bcrypt.hash(DEMO_PASSWORD, 10));
}

/** Idempotent: upserts users, then wipes appointment data and re-inserts the 3 seed appointments. */
export async function seedDemoData(): Promise<void> {
  const passwordHash = await demoHash();
  for (const u of DEMO_USERS) {
    const profile = {
      phone: u.phone ?? null,
      dateOfBirth: u.dateOfBirth ?? null,
      gender: u.gender ?? null,
      bloodGroup: u.bloodGroup ?? null,
      allergies: u.allergies ?? null,
      conditions: u.conditions ?? null,
      medications: u.medications ?? null,
      emergencyContact: u.emergencyContact ?? null,
    };
    await db
      .insert(users)
      .values({ email: u.email, name: u.name, role: u.role, doctorId: u.doctorId, passwordHash, ...profile })
      .onConflictDoUpdate({
        target: users.email,
        set: { name: u.name, role: u.role, doctorId: u.doctorId, passwordHash, active: true, ...profile },
      });
  }
  const all = await db.select({ id: users.id, email: users.email, name: users.name }).from(users);
  const byEmail = new Map(all.map((u) => [u.email, u]));

  await db.transaction(async (tx) => {
    // FK order: notifications/records/chat archive reference users only; keep email_outbox (audit trail).
    await tx.delete(notifications);
    await tx.delete(medicalRecords);
    await tx.delete(chatArchive);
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
    for (const v of PAST_VISITS) {
      const patient = byEmail.get(v.email)!;
      const [row] = await tx
        .insert(appointments)
        .values({ patientId: patient.id, doctorId: v.doctorId, date: v.date, time: v.time, status: v.status, forWhom: v.forWhom })
        .returning({ id: appointments.id });
      await tx.insert(changeLog).values([
        { appointmentId: row.id, action: "SEEDED", newDate: v.date, newTime: v.time, byUserId: null, byLabel: "System (seed)" },
        { appointmentId: row.id, action: v.status, oldDate: v.date, oldTime: v.time, newDate: v.date, newTime: v.time, byUserId: null, byLabel: "System (seed)" },
      ]);
      if (v.record) {
        const author = byEmail.get(`${v.doctorId}@shifacare.example`)!;
        await tx.insert(medicalRecords).values({ patientId: patient.id, doctorId: v.doctorId, authorId: author.id, appointmentId: row.id, visitDate: v.date, ...v.record });
      }
    }
  });
}
