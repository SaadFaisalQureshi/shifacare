"use client";

import Link from "next/link";
import { CalendarDays } from "lucide-react";
import type { Role } from "@/lib/contracts";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { AdminStats } from "./use-admin-data";
import { SectionHeader, StatusMessage, cardCls, formatWhen } from "./shared";

const ROLE_LABEL: Record<Role, string> = { PATIENT: "Patients", RECEPTION: "Reception", DOCTOR: "Doctors", ADMIN: "Admins" };
const STATUS_LABEL = { BOOKED: "Booked", COMPLETED: "Completed", CANCELLED: "Cancelled", NO_SHOW: "No-show" } as const;
const EMAIL_TONE = { SENT: "text-emerald-700", SKIPPED: "text-amber-700", FAILED: "text-destructive" } as const;

function Tile({ label, value, tone }: { label: string; value: number | string; tone?: string }) {
  return (
    <div className="rounded-2xl bg-[var(--clinic-soft-blue)] px-4 py-3">
      <p className={cn("text-2xl font-semibold tabular-nums text-[var(--clinic-blue)]", tone)}>{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className={cardCls} aria-label={title}>
      <h3 className="mb-3 text-sm font-semibold tracking-wide text-muted-foreground uppercase">{title}</h3>
      <div className="grid grid-cols-2 gap-3">{children}</div>
    </section>
  );
}

export function Overview({ stats, error }: { stats: AdminStats | null; error: boolean }) {
  return (
    <section id="overview" aria-labelledby="admin-overview-title" className="min-w-0">
      <SectionHeader
        id="admin-overview-title"
        title="Admin overview"
        hint="Clinic-wide numbers, refreshed every few seconds."
        action={
          <Link href="/reception" className={cn(buttonVariants({ variant: "default" }), "h-11 px-4")}>
            <CalendarDays />
            Open schedule
          </Link>
        }
      />
      {!stats ? (
        error ? (
          <StatusMessage tone="error">Could not load clinic stats. Retrying…</StatusMessage>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4" aria-busy="true">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-40 rounded-[1.4rem]" />
            ))}
          </div>
        )
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <Group title="Users by role">
              {(Object.keys(ROLE_LABEL) as Role[]).map((r) => (
                <Tile key={r} label={ROLE_LABEL[r]} value={stats.usersByRole[r]} />
              ))}
            </Group>
            <Group title="Appointments">
              {(Object.keys(STATUS_LABEL) as (keyof typeof STATUS_LABEL)[]).map((s) => (
                <Tile key={s} label={STATUS_LABEL[s]} value={stats.appointmentsByStatus[s]} />
              ))}
            </Group>
            <Group title="Upcoming booked">
              <Tile label="Today" value={stats.today} />
              <Tile label="Today onward" value={stats.upcoming} />
            </Group>
            <Group title="Emails">
              {(["SENT", "SKIPPED", "FAILED"] as const).map((s) => (
                <Tile key={s} label={s.charAt(0) + s.slice(1).toLowerCase()} value={stats.emails[s]} tone={EMAIL_TONE[s]} />
              ))}
            </Group>
          </div>
          <div className={cn(cardCls, "mt-4")}>
            <h3 className="mb-3 text-sm font-semibold tracking-wide text-muted-foreground uppercase">Recent activity</h3>
            {stats.recentEmails.length === 0 ? (
              <StatusMessage>No activity yet.</StatusMessage>
            ) : (
              <ul className="divide-y divide-border">
                {stats.recentEmails.slice(0, 5).map((e) => (
                  <li key={e.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5 text-sm">
                    <span className="min-w-0 break-words">
                      <span className={cn("font-semibold", EMAIL_TONE[e.status as keyof typeof EMAIL_TONE])}>{e.status}</span>
                      {" · "}
                      {e.subject}
                      <span className="text-muted-foreground"> to {e.to}</span>
                    </span>
                    <time dateTime={e.createdAt} className="text-xs text-muted-foreground">
                      {formatWhen(e.createdAt)}
                    </time>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </section>
  );
}
