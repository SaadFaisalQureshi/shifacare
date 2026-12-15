import { Badge } from "@/components/ui/badge";
import type { AppointmentStatus } from "@/lib/contracts";

const MAP: Record<AppointmentStatus, { label: string; cls: string }> = {
  BOOKED: { label: "Booked", cls: "bg-primary/12 text-primary hover:bg-primary/12" },
  COMPLETED: { label: "Completed", cls: "bg-emerald-100 text-emerald-800 hover:bg-emerald-100" },
  NO_SHOW: { label: "No-show", cls: "bg-amber-100 text-amber-800 hover:bg-amber-100" },
  CANCELLED: { label: "Cancelled", cls: "bg-muted text-muted-foreground line-through hover:bg-muted" },
};

export function ApptStatusBadge({ status }: { status: AppointmentStatus }) {
  const s = MAP[status];
  return <Badge className={s.cls}>{s.label}</Badge>;
}
