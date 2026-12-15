"use client";

import { useState } from "react";
import { toast } from "sonner";
import { CalendarCheck, CalendarX2, CheckCircle2, UserX, XCircle, ClipboardList } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateLong } from "@/lib/clinic";
import type { AppointmentView } from "@/lib/contracts";
import { ApptStatusBadge } from "./status-badge";

type Action = "COMPLETED" | "NO_SHOW" | "CANCELLED";

function Tile({ label, value, icon }: { label: string; value?: number; icon: React.ReactNode }) {
  return (
    <div className="rounded-2xl border bg-card p-3 sm:p-4">
      <div className="flex items-center justify-between gap-2 text-muted-foreground">
        <span className="text-xs font-medium uppercase tracking-wide">{label}</span>
        {icon}
      </div>
      <div className="mt-2 text-3xl font-semibold tabular-nums">{value === undefined ? <Skeleton className="h-9 w-12" /> : value}</div>
    </div>
  );
}

function AppointmentCard({
  a,
  clinicDate,
  busy,
  onAction,
  onOpen,
}: {
  a: AppointmentView;
  clinicDate: string;
  busy: boolean;
  onAction: (a: AppointmentView, s: Action) => void;
  onOpen: (patientId: string) => void;
}) {
  const active = a.status === "BOOKED";
  const tooEarly = a.date > clinicDate;
  return (
    <li className="min-w-0 wrap-anywhere rounded-2xl border bg-card p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-lg font-semibold tabular-nums">{a.time}</div>
          <div className="font-medium">{a.patientName}</div>
        </div>
        <ApptStatusBadge status={a.status} />
      </div>
      <div className="mt-1 text-sm text-muted-foreground">
        {a.date === clinicDate ? "Today" : formatDateLong(a.date)}
        {a.reason ? ` · ${a.reason}` : ""}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {active && (
          <>
            <Button className="h-11 flex-1 sm:flex-none sm:px-4" disabled={busy || tooEarly} title={tooEarly ? "Can only be closed on or after its date" : undefined} onClick={() => onAction(a, "COMPLETED")}>
              <CheckCircle2 /> Completed
            </Button>
            <Button variant="secondary" className="h-11 flex-1 sm:flex-none sm:px-4" disabled={busy || tooEarly} onClick={() => onAction(a, "NO_SHOW")}>
              <UserX /> No-show
            </Button>
            <Button variant="destructive" className="h-11 flex-1 sm:flex-none sm:px-4" disabled={busy} onClick={() => onAction(a, "CANCELLED")}>
              <XCircle /> Cancel
            </Button>
          </>
        )}
        <Button variant="outline" className="h-11 flex-1 sm:ml-auto sm:flex-none sm:px-4" onClick={() => onOpen(a.patientId)}>
          <ClipboardList /> Open patient
        </Button>
      </div>
    </li>
  );
}

export function TodaySection({
  doctorName,
  clinicDate,
  appointments,
  error,
  onChanged,
  onSelectPatient,
}: {
  doctorName: string;
  clinicDate: string;
  appointments: AppointmentView[] | null;
  error: boolean;
  onChanged: () => Promise<void>;
  onSelectPatient: (id: string) => void;
}) {
  const [busyId, setBusyId] = useState<string | null>(null);

  const today = appointments?.filter((a) => a.date === clinicDate);
  const upcoming = appointments?.filter((a) => a.date > clinicDate && a.status === "BOOKED");
  const todayActive = today?.filter((a) => a.status !== "CANCELLED");
  const sortFn = (x: AppointmentView, y: AppointmentView) => (x.date + x.time).localeCompare(y.date + y.time);

  async function act(a: AppointmentView, status: Action) {
    if (status === "CANCELLED" && !window.confirm(`Cancel ${a.patientName}'s appointment at ${a.time}? The patient will be notified.`)) return;
    setBusyId(a.id);
    try {
      const res = await fetch(`/api/appointments/${a.id}/status`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const body = (await res.json().catch(() => null)) as { ok?: boolean; message?: string; error?: string } | null;
      if (res.ok && body?.ok !== false) toast.success(body?.message ?? "Updated");
      else toast.error(body?.message ?? body?.error ?? "Could not update the appointment");
      await onChanged();
      window.dispatchEvent(new Event("appointments:refresh"));
    } catch {
      toast.error("Network error. Please try again.");
    } finally {
      setBusyId(null);
    }
  }

  const empty = (text: string) => (
    <div className="flex flex-col items-center gap-2 rounded-2xl border bg-card py-10 text-center">
      <CalendarX2 className="size-7 text-muted-foreground" />
      <p className="text-sm text-muted-foreground">{text}</p>
    </div>
  );

  const list = (rows: AppointmentView[]) => (
    <ul className="grid gap-3 md:grid-cols-2">
      {rows.sort(sortFn).map((a) => (
        <AppointmentCard key={a.id} a={a} clinicDate={clinicDate} busy={busyId === a.id} onAction={act} onOpen={(id) => { onSelectPatient(id); document.getElementById("patients")?.scrollIntoView({ behavior: "smooth" }); }} />
      ))}
    </ul>
  );

  return (
    <section id="today" aria-labelledby="today-h" className="scroll-mt-24 space-y-4">
      <div>
        <h1 id="today-h" className="text-2xl font-semibold">Today&apos;s schedule</h1>
        <p className="text-sm text-muted-foreground">
          {doctorName} · {formatDateLong(clinicDate)}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Today" value={todayActive?.length} icon={<CalendarCheck className="size-4" />} />
        <Tile label="Completed" value={today?.filter((a) => a.status === "COMPLETED").length} icon={<CheckCircle2 className="size-4" />} />
        <Tile label="No-shows" value={today?.filter((a) => a.status === "NO_SHOW").length} icon={<UserX className="size-4" />} />
        <Tile label="Upcoming" value={upcoming?.length} icon={<CalendarCheck className="size-4" />} />
      </div>

      {!appointments ? (
        error ? (
          <p role="alert" className="rounded-2xl border bg-card p-4 text-sm text-destructive">Could not load your appointments. Retrying…</p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">{[0, 1].map((i) => <Skeleton key={i} className="h-36 w-full rounded-2xl" />)}</div>
        )
      ) : (
        <>
          {error && <p role="alert" className="text-sm text-destructive">Connection problem. Showing the last loaded data.</p>}
          <h2 className="text-lg font-semibold">Today</h2>
          {today && today.length > 0 ? list([...today]) : empty("No appointments today.")}
          <h2 className="pt-2 text-lg font-semibold">Upcoming</h2>
          {upcoming && upcoming.length > 0 ? list([...upcoming]) : empty("No upcoming appointments.")}
        </>
      )}
    </section>
  );
}
