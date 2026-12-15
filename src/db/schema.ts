import { sql } from "drizzle-orm";
import { index, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(), // always stored lowercase
  passwordHash: text("password_hash").notNull(),
  name: text("name").notNull(),
  role: text("role", { enum: ["PATIENT", "RECEPTION", "DOCTOR"] }).notNull(),
  doctorId: text("doctor_id"),
});

export const appointments = pgTable(
  "appointments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    patientId: uuid("patient_id").notNull().references(() => users.id),
    doctorId: text("doctor_id").notNull(),
    date: text("date").notNull(), // YYYY-MM-DD
    time: text("time").notNull(), // HH:MM
    status: text("status", { enum: ["BOOKED", "CANCELLED"] }).notNull().default("BOOKED"),
    reason: text("reason"),
    forWhom: text("for_whom"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // Hard double-booking guarantee: one BOOKED row per doctor/date/time.
    uniqueIndex("appointments_active_slot_uq").on(t.doctorId, t.date, t.time).where(sql`${t.status} = 'BOOKED'`),
    index("appointments_patient_idx").on(t.patientId),
  ],
);

export const changeLog = pgTable("change_log", {
  id: uuid("id").primaryKey().defaultRandom(),
  appointmentId: uuid("appointment_id").notNull(),
  action: text("action", { enum: ["BOOKED", "RESCHEDULED", "CANCELLED", "SEEDED"] }).notNull(),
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

export const chatMessages = pgTable("chat_messages", {
  patientId: uuid("patient_id").primaryKey().references(() => users.id),
  messages: jsonb("messages").notNull().default(sql`'[]'::jsonb`),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
