import { CalendarCheck, History, Stethoscope } from "lucide-react";
import { DOCTORS } from "@/lib/clinic";
import type { AppointmentView, ChangeLogView } from "@/lib/contracts";
import { Skeleton } from "@/components/ui/skeleton";

function Tile({ label, value, icon, hint }: { label: string; value?: number; icon: React.ReactNode; hint?: string }) {
  return (
    <div className="staff-stat">
      <div className="flex items-center justify-between gap-2 text-muted-foreground">
        <span className="text-xs font-medium uppercase tracking-wide">{label}</span>
        <span className="staff-stat-icon">{icon}</span>
      </div>
      <div className="mt-2 text-3xl font-semibold tabular-nums">{value === undefined ? <Skeleton className="h-9 w-12" /> : value}</div>
      {hint && <div className="mt-0.5 text-xs text-muted-foreground">{hint}</div>}
    </div>
  );
}

export function StatTiles({
  appointments,
  history,
  doctorId,
}: {
  appointments: AppointmentView[] | null;
  history: ChangeLogView[] | null;
  doctorId: string | null;
}) {
  const booked = appointments?.filter((a) => a.status === "BOOKED");
  const changes = history?.filter((h) => h.action !== "SEEDED").length;
  const doctors = doctorId ? DOCTORS.filter((doctor) => doctor.id === doctorId) : DOCTORS;
  return (
    <div className="staff-stats" data-personal={!!doctorId}>
      <Tile label="Booked" value={booked?.length} icon={<CalendarCheck className="size-4" />} hint="Active appointments" />
      {doctors.map((d) => (
        <Tile
          key={d.id}
          label={d.shortName}
          value={booked?.filter((a) => a.doctorId === d.id).length}
          icon={<Stethoscope className="size-4" />}
          hint={d.speciality}
        />
      ))}
      <Tile
        label="Changes today"
        value={changes}
        icon={<History className="size-4" />}
        hint="By patients and reception"
      />
    </div>
  );
}
