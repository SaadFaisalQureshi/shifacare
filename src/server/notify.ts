import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { after } from "next/server";
import { db } from "@/db";
import { emailOutbox, notifications, users } from "@/db/schema";
import { formatSlotLong, getDoctor } from "@/lib/clinic";
import { buildAnnouncement, type Announcement } from "@/lib/announce-text";
import type { NotificationView, Role } from "@/lib/contracts";

/** Event kinds that trigger notifications. */
export type NotifyKind = "BOOKED" | "RESCHEDULED" | "CANCELLED" | "COMPLETED" | "NO_SHOW" | "RECORD" | "SYSTEM";

const HOME: Record<Role, string> = { PATIENT: "/patient", RECEPTION: "/reception", DOCTOR: "/doctor", ADMIN: "/admin" };

// ---------------- email ----------------

/**
 * Sends one email through Resend (https://resend.com) when RESEND_API_KEY is set, otherwise records it as
 * SKIPPED. Every attempt lands in email_outbox so delivery is auditable. EMAIL_OVERRIDE_TO redirects all mail
 * to one inbox (handy for demos, since the seeded @shifacare.example addresses cannot receive mail).
 */
export async function sendEmail(to: string, subject: string, body: string): Promise<"SENT" | "SKIPPED" | "FAILED"> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM || "ShifaCare <onboarding@resend.dev>";
  const target = process.env.EMAIL_OVERRIDE_TO || to;
  let status: "SENT" | "SKIPPED" | "FAILED" = "SKIPPED";
  let error: string | null = null;

  if (!key) error = "RESEND_API_KEY not configured";
  else if (/@[^@]+\.example$/i.test(target)) error = "Demo address (.example) cannot receive mail";
  else {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from, to: [target], subject, text: body + (target !== to ? `\n\n(Originally addressed to ${to})` : "") }),
        signal: AbortSignal.timeout(10_000),
      });
      if (res.ok) status = "SENT";
      else {
        status = "FAILED";
        error = `Resend ${res.status}: ${(await res.text()).slice(0, 300)}`;
      }
    } catch (e) {
      status = "FAILED";
      error = e instanceof Error ? e.message : String(e);
    }
  }
  try {
    await db.insert(emailOutbox).values({ to, subject, body, status, error });
  } catch (e) {
    console.error("[email] outbox write failed", e instanceof Error ? e.message : e);
  }
  return status;
}

/** Runs work after the response when inside a request; otherwise just starts it. Never throws. */
function background(work: () => Promise<unknown>) {
  const safe = () => work().catch((e) => console.error("[notify]", e instanceof Error ? e.message : e));
  try {
    after(safe);
  } catch {
    void safe();
  }
}

// ---------------- in-app ----------------

export async function createNotifications(
  rows: { userId: string; kind: NotifyKind; title: string; body: string; link?: string | null; speech?: Announcement | null }[],
): Promise<void> {
  if (rows.length === 0) return;
  await db.insert(notifications).values(rows.map((r) => ({ ...r, link: r.link ?? null, speech: r.speech ?? null })));
}

export async function listNotifications(userId: string, limit = 30): Promise<{ items: NotificationView[]; unread: number }> {
  const rows = await db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.createdAt))
    .limit(Math.min(Math.max(limit, 1), 100));
  const unreadRows = await db
    .select({ id: notifications.id })
    .from(notifications)
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
  return {
    unread: unreadRows.length,
    items: rows.map((n) => ({
      id: n.id,
      kind: n.kind,
      title: n.title,
      body: n.body,
      link: n.link,
      speech: (n.speech as Announcement | null) ?? null,
      read: n.readAt !== null,
      createdAt: n.createdAt.toISOString(),
    })),
  };
}

/** Marks the given notifications (or all when ids is omitted) as read, only for this user. */
export async function markNotificationsRead(userId: string, ids?: string[]): Promise<void> {
  const conds = [eq(notifications.userId, userId), isNull(notifications.readAt)];
  if (ids && ids.length) conds.push(inArray(notifications.id, ids));
  await db.update(notifications).set({ readAt: new Date() }).where(and(...conds));
}

// ---------------- appointment events ----------------

export interface ApptEvent {
  kind: Exclude<NotifyKind, "RECORD" | "SYSTEM">;
  patientId: string;
  doctorId: string;
  date: string;
  time: string;
  old?: { date: string; time: string; doctorId?: string } | null;
  actorId?: string | null;
  actorLabel: string;
}

const VERB: Record<ApptEvent["kind"], string> = {
  BOOKED: "booked",
  RESCHEDULED: "rescheduled",
  CANCELLED: "cancelled",
  COMPLETED: "marked completed",
  NO_SHOW: "marked as no-show",
};

const TITLE: Record<ApptEvent["kind"], string> = {
  BOOKED: "Appointment booked",
  RESCHEDULED: "Appointment rescheduled",
  CANCELLED: "Appointment cancelled",
  COMPLETED: "Visit completed",
  NO_SHOW: "Missed appointment",
};

/**
 * Notifies the patient, the doctor and the front desk about an appointment change:
 * in-app rows are written now (so bells update on the next poll); emails go out after the response.
 */
export async function announceAppointment(ev: ApptEvent): Promise<void> {
  try {
    const doctorName = getDoctor(ev.doctorId)?.name ?? ev.doctorId;
    const slot = formatSlotLong(ev.date, ev.time);
    const oldSlot = ev.old ? formatSlotLong(ev.old.date, ev.old.time) : null;

    const everyone = await db
      .select({ id: users.id, email: users.email, name: users.name, role: users.role, doctorId: users.doctorId })
      .from(users)
      .where(eq(users.active, true));
    const patient = everyone.find((u) => u.id === ev.patientId);
    const staff = everyone.filter(
      (u) => u.role === "RECEPTION" || (u.role === "DOCTOR" && (u.doctorId === ev.doctorId || (!!ev.old?.doctorId && u.doctorId === ev.old.doctorId))),
    );
    const patientName = patient?.name ?? "A patient";
    const title = TITLE[ev.kind];

    const forPatient =
      ev.kind === "RESCHEDULED"
        ? `Your appointment with ${doctorName} moved from ${oldSlot} to ${slot}.`
        : ev.kind === "CANCELLED"
          ? `Your appointment with ${doctorName} on ${slot} was cancelled.`
          : ev.kind === "BOOKED"
            ? `You are booked with ${doctorName} on ${slot}.`
            : `Your appointment with ${doctorName} on ${slot} was ${VERB[ev.kind]}.`;
    const forStaff =
      ev.kind === "RESCHEDULED"
        ? `${patientName} with ${doctorName}: ${oldSlot} → ${slot}. By ${ev.actorLabel}.`
        : `${patientName} with ${doctorName} on ${slot} was ${VERB[ev.kind]}. By ${ev.actorLabel}.`;

    const speechFor = (audience: "patient" | "staff") =>
      buildAnnouncement({ kind: ev.kind, audience, doctorId: ev.doctorId, date: ev.date, time: ev.time, patientName });
    const people = [
      ...(patient ? [{ ...patient, body: forPatient, speech: speechFor("patient") }] : []),
      ...staff.map((s) => ({ ...s, body: forStaff, speech: speechFor("staff") })),
    ];

    await createNotifications(
      people.filter((p) => p.id !== ev.actorId).map((p) => ({ userId: p.id, kind: ev.kind, title, body: p.body, link: HOME[p.role], speech: p.speech })),
    );

    // Book / cancel / reschedule emails go to patient, doctor and front desk (the actor too, as a receipt).
    if (ev.kind === "BOOKED" || ev.kind === "CANCELLED" || ev.kind === "RESCHEDULED") {
      background(() =>
        Promise.allSettled(
          people.map((p) =>
            sendEmail(
              p.email,
              `ShifaCare: ${title} — ${doctorName}, ${slot}`,
              `Assalam-o-Alaikum ${p.name},\n\n${p.body}\n\n— ShifaCare Clinic\nThis is an automated message.`,
            ),
          ),
        ),
      );
    }
  } catch (e) {
    // Notifications must never break the booking itself.
    console.error("[notify] announce failed", e instanceof Error ? e.message : e);
  }
}
