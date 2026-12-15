/**
 * Idempotent, additive schema migration (v2: profiles, admin, notifications, email outbox,
 * medical records, chat archive). Safe to run repeatedly. Used instead of `drizzle-kit push`,
 * whose introspection crashes on this Supabase database. Keep in step with src/db/schema.ts.
 */
import { config } from "dotenv";
import postgres from "postgres";

config({ path: ".env.local" });

const STATEMENTS = [
  // users: profile + active flag
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS active boolean NOT NULL DEFAULT true`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS phone text`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS date_of_birth text`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS gender text`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS blood_group text`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS allergies text`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS conditions text`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS medications text`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS emergency_contact text`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now()`,

  `CREATE TABLE IF NOT EXISTS notifications (
     id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
     user_id uuid NOT NULL REFERENCES users(id),
     kind text NOT NULL,
     title text NOT NULL,
     body text NOT NULL,
     link text,
     read_at timestamptz,
     created_at timestamptz NOT NULL DEFAULT now())`,
  `ALTER TABLE notifications ADD COLUMN IF NOT EXISTS speech jsonb`,
  `CREATE INDEX IF NOT EXISTS notifications_user_idx ON notifications (user_id, created_at)`,

  `CREATE TABLE IF NOT EXISTS email_outbox (
     id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
     "to" text NOT NULL,
     subject text NOT NULL,
     body text NOT NULL,
     status text NOT NULL,
     error text,
     created_at timestamptz NOT NULL DEFAULT now())`,

  `CREATE TABLE IF NOT EXISTS medical_records (
     id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
     patient_id uuid NOT NULL REFERENCES users(id),
     doctor_id text NOT NULL,
     author_id uuid REFERENCES users(id),
     appointment_id uuid,
     visit_date text NOT NULL,
     complaint text,
     diagnosis text,
     notes text,
     prescription text,
     follow_up text,
     created_at timestamptz NOT NULL DEFAULT now(),
     updated_at timestamptz NOT NULL DEFAULT now())`,
  `CREATE INDEX IF NOT EXISTS medical_records_patient_idx ON medical_records (patient_id, visit_date)`,

  `CREATE TABLE IF NOT EXISTS chat_archive (
     id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
     patient_id uuid NOT NULL REFERENCES users(id),
     title text NOT NULL,
     messages jsonb NOT NULL,
     created_at timestamptz NOT NULL DEFAULT now())`,
  `CREATE INDEX IF NOT EXISTS chat_archive_patient_idx ON chat_archive (patient_id, created_at)`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS pending_approval boolean NOT NULL DEFAULT false`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS requested_speciality text`,
  `CREATE UNIQUE INDEX IF NOT EXISTS appointments_patient_slot_uq ON appointments (patient_id, date, time) WHERE status = 'BOOKED'`,
];

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const sql = postgres(url, { prepare: false, max: 1 });
  try {
    for (const s of STATEMENTS) await sql.unsafe(s);
    const tables = await sql<{ table_name: string }[]>`
      select table_name from information_schema.tables where table_schema = 'public' order by 1`;
    console.log(`Migration applied (${STATEMENTS.length} statements). Tables:`, tables.map((t) => t.table_name).join(", "));
  } finally {
    await sql.end();
  }
}

main().catch((e) => {
  console.error("Migration failed:", e instanceof Error ? e.message : e);
  process.exit(1);
});
