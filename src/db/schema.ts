import { sql } from "drizzle-orm";
import { boolean, index, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(), // always stored lowercase
  passwordHash: text("password_hash").notNull(),
  name: text("name").notNull(),
  role: text("role", { enum: ["PATIENT", "RECEPTION", "DOCTOR", "ADMIN"] }).notNull(),
  doctorId: text("doctor_id"),
  active: boolean("active").notNull().default(true),
  // Self-registered doctors wait here until an admin approves them.
  pendingApproval: boolean("pending_approval").notNull().default(false),
  requestedSpeciality: text("requested_speciality"),
  // Patient profile (all optional). Contact fields are visible to staff; health fields to the patient and doctors only.
  phone: text("phone"),
  dateOfBirth: text("date_of_birth"), // YYYY-MM-DD
  gender: text("gender"),
  bloodGroup: text("blood_group"),
  allergies: text("allergies"),
  conditions: text("conditions"),
  medications: text("medications"),
  emergencyContact: text("emergency_contact"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** In-app notifications (bell + browser popup with sound). One row per recipient. */
export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id),
    kind: text("kind").notNull(), // BOOKED | RESCHEDULED | CANCELLED | COMPLETED | NO_SHOW | RECORD | SYSTEM
    title: text("title").notNull(),
    body: text("body").notNull(),
    link: text("link"),
    speech: jsonb("speech"), // {en, ur, roman} spoken by the browser voice
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("notifications_user_idx").on(t.userId, t.createdAt)],
);

/** Every email the app tries to send (sent, skipped or failed), so delivery is auditable even without a provider key. */
export const emailOutbox = pgTable("email_outbox", {
  id: uuid("id").primaryKey().defaultRandom(),
  to: text("to").notNull(),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  status: text("status", { enum: ["SENT", "SKIPPED", "FAILED"] }).notNull(),
  error: text("error"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const appointments = pgTable(
  "appointments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    patientId: uuid("patient_id").notNull().references(() => users.id),
    doctorId: text("doctor_id").notNull(),
    date: text("date").notNull(), // YYYY-MM-DD
    time: text("time").notNull(), // HH:MM
    status: text("status", { enum: ["BOOKED", "CANCELLED", "COMPLETED", "NO_SHOW"] }).notNull().default("BOOKED"),
    reason: text("reason"),
    forWhom: text("for_whom"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // Hard double-booking guarantee: one BOOKED row per doctor/date/time.
    uniqueIndex("appointments_active_slot_uq").on(t.doctorId, t.date, t.time).where(sql`${t.status} = 'BOOKED'`),
    uniqueIndex("appointments_patient_slot_uq").on(t.patientId, t.date, t.time).where(sql`${t.status} = 'BOOKED'`),
    index("appointments_patient_idx").on(t.patientId),
  ],
);

export const changeLog = pgTable("change_log", {
  id: uuid("id").primaryKey().defaultRandom(),
  appointmentId: uuid("appointment_id").notNull(),
  action: text("action", { enum: ["BOOKED", "RESCHEDULED", "CANCELLED", "SEEDED", "COMPLETED", "NO_SHOW"] }).notNull(),
  oldDate: text("old_date"),
  oldTime: text("old_time"),
  newDate: text("new_date"),
  newTime: text("new_time"),
  byUserId: uuid("by_user_id"),
  byLabel: text("by_label").notNull(),
  at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
});

export const proposals = pgTable(
  "proposals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    patientId: uuid("patient_id").notNull().references(() => users.id),
    payload: jsonb("payload").notNull(),
    status: text("status", { enum: ["PENDING", "CONFIRMED", "CANCELLED", "SUPERSEDED"] }).notNull().default("PENDING"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("proposals_patient_idx").on(t.patientId, t.status)],
);

/** Clinical visit records. Written by doctors; readable by the patient and doctors only (never reception/admin). */
export const medicalRecords = pgTable(
  "medical_records",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    patientId: uuid("patient_id").notNull().references(() => users.id),
    doctorId: text("doctor_id").notNull(),
    authorId: uuid("author_id").references(() => users.id),
    appointmentId: uuid("appointment_id"),
    visitDate: text("visit_date").notNull(), // YYYY-MM-DD
    complaint: text("complaint"),
    diagnosis: text("diagnosis"),
    notes: text("notes"),
    prescription: text("prescription"),
    followUp: text("follow_up"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("medical_records_patient_idx").on(t.patientId, t.visitDate)],
);

/** Past chat conversations, archived when the patient starts a new chat. */
export const chatArchive = pgTable(
  "chat_archive",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    patientId: uuid("patient_id").notNull().references(() => users.id),
    title: text("title").notNull(),
    messages: jsonb("messages").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("chat_archive_patient_idx").on(t.patientId, t.createdAt)],
);

export const chatMessages = pgTable("chat_messages", {
  patientId: uuid("patient_id").primaryKey().references(() => users.id),
  messages: jsonb("messages").notNull().default(sql`'[]'::jsonb`),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
