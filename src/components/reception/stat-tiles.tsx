import { CalendarCheck, History, Stethoscope } from "lucide-react";
import { DOCTORS } from "@/lib/clinic";
import type { AppointmentView, ChangeLogView } from "@/lib/contracts";
import { Skeleton } from "@/components/ui/skeleton";

function Tile({ label, value, icon, hint }: { label: string; value?: number; icon: React.ReactNode; hint?: string }) {
  return (
    <div className="rounded-2xl border bg-card p-4 shadow-sm">
      <div className="flex items-center justify-between text-muted-foreground">
        <span className="text-xs font-medium uppercase tracking-wide">{label}</span>
        <span className="text-primary">{icon}</span>
      </div>
      <div className="mt-2 text-3xl font-semibold tabular-nums">{value === undefined ? <Skeleton className="h-9 w-12" /> : value}</div>
      {hint && <div className="mt-0.5 truncate text-xs text-muted-foreground">{hint}</div>}
    </div>
  );
}

export function StatTiles({
  appointments,
  history,
}: {
  appointments: AppointmentView[] | null;
  history: ChangeLogView[] | null;
}) {
  const booked = appointments?.filter((a) => a.status === "BOOKED");
  const changes = history?.filter((h) => h.action !== "SEEDED").length;
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
      <Tile label="Booked" value={booked?.length} icon={<CalendarCheck className="size-4" />} hint="Active appointments" />
      {DOCTORS.map((d) => (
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
