import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateLong } from "@/lib/clinic";
import type { AppointmentView } from "@/lib/contracts";
import { cn } from "@/lib/utils";
import { CalendarX2 } from "lucide-react";

export function StatusBadge({ status }: { status: AppointmentView["status"] }) {
  return status === "BOOKED" ? (
    <Badge className="bg-primary/12 text-primary hover:bg-primary/12">Booked</Badge>
  ) : (
    <Badge variant="secondary" className="text-muted-foreground line-through decoration-muted-foreground/50">
      Cancelled
    </Badge>
  );
}

function updated(iso: string) {
  return new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Karachi" });
}

export function AppointmentsTable({
  appointments,
  error,
  fresh,
}: {
  appointments: AppointmentView[] | null;
  error: boolean;
  fresh: Set<string>;
}) {
  if (!appointments) {
    return (
      <div className="space-y-2 rounded-2xl border bg-card p-4">
        {error ? <p className="text-sm text-destructive">Could not load appointments.</p> : [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-10 w-full" />)}
      </div>
    );
  }
  const rows = [...appointments].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  if (rows.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-2xl border bg-card py-14 text-center">
        <CalendarX2 className="size-8 text-muted-foreground" />
        <p className="font-medium">No appointments match</p>
        <p className="text-sm text-muted-foreground">Try clearing the filters.</p>
      </div>
    );
  }
  return (
    <>
      <div className="hidden overflow-x-auto rounded-2xl border bg-card shadow-sm lg:block">
        <table className="w-full text-sm">
          <thead className="bg-muted/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-3 font-medium">Patient</th>
              <th className="px-4 py-3 font-medium">Doctor</th>
              <th className="px-4 py-3 font-medium">Date</th>
              <th className="px-4 py-3 font-medium">Time</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 text-right font-medium">Updated</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.id} className={cn("border-t", fresh.has(a.id) && "row-flash", a.status === "CANCELLED" && "text-muted-foreground")}>
                <td className="px-4 py-3 font-medium">{a.patientName}</td>
                <td className="px-4 py-3">
                  <div>{a.doctorName}</div>
                  <div className="text-xs text-muted-foreground">{a.speciality}</div>
                </td>
                <td className="px-4 py-3">{formatDateLong(a.date)}</td>
                <td className="px-4 py-3 tabular-nums">{a.time}</td>
                <td className="px-4 py-3">
                  <StatusBadge status={a.status} />
                </td>
                <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">{updated(a.updatedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 lg:hidden">
        {rows.map((a) => (
          <li key={a.id} className={cn("min-w-0 wrap-anywhere rounded-2xl border bg-card p-4 shadow-sm", fresh.has(a.id) && "row-flash")}>
            <div className="flex items-start justify-between gap-2">
              <div className="font-medium">{a.patientName}</div>
              <StatusBadge status={a.status} />
            </div>
            <div className="mt-1 text-sm">
              {a.doctorName} <span className="text-muted-foreground">· {a.speciality}</span>
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-sm text-muted-foreground">
              <span>
                {formatDateLong(a.date)} · <span className="tabular-nums text-foreground">{a.time}</span>
              </span>
              <span className="text-xs">Upd. {updated(a.updatedAt)}</span>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
