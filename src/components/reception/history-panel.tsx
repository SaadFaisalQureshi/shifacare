import { ArrowRight, CalendarPlus, CalendarSync, CalendarX, Sprout } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateShort } from "@/lib/clinic";
import type { ChangeAction, ChangeLogView } from "@/lib/contracts";
import { cn } from "@/lib/utils";

const META: Record<ChangeAction, { label: string; icon: React.ReactNode; tone: string }> = {
  BOOKED: { label: "Booked", icon: <CalendarPlus className="size-3.5" />, tone: "bg-primary/12 text-primary" },
  RESCHEDULED: { label: "Rescheduled", icon: <CalendarSync className="size-3.5" />, tone: "bg-amber-100 text-amber-800" },
  CANCELLED: { label: "Cancelled", icon: <CalendarX className="size-3.5" />, tone: "bg-destructive/10 text-destructive" },
  SEEDED: { label: "Seeded", icon: <Sprout className="size-3.5" />, tone: "bg-muted text-muted-foreground" },
};

const slot = (d?: string | null, t?: string | null) => (d && t ? `${formatDateShort(d)} ${t}` : null);
const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Karachi" });

export function HistoryPanel({ history, fresh }: { history: ChangeLogView[] | null; fresh: Set<string> }) {
  const items = history ? history.filter((h) => h.action !== "SEEDED") : null;
  return (
    <aside className="h-fit rounded-2xl border bg-card shadow-sm lg:sticky lg:top-24">
      <div className="border-b px-4 py-3">
        <h2 className="font-semibold">Change history</h2>
        <p className="text-xs text-muted-foreground">Newest first</p>
      </div>
      <div className="max-h-[32rem] overflow-y-auto p-2">
        {!items ? (
          <div className="space-y-2 p-2">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">No changes yet. Bookings made by patients will appear here live.</p>
        ) : (
          <ol className="space-y-1">
            {items.map((h) => {
              const m = META[h.action];
              const oldS = slot(h.oldDate, h.oldTime);
              const newS = slot(h.newDate, h.newTime);
              return (
                <li key={h.id} className={cn("rounded-xl p-3", fresh.has(h.id) && "row-flash")}>
                  <div className="flex items-center justify-between gap-2">
                    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium", m.tone)}>
                      {m.icon}
                      {m.label}
                    </span>
                    <span className="text-xs tabular-nums text-muted-foreground">{clock(h.at)}</span>
                  </div>
                  <div className="mt-1.5 text-sm font-medium">
                    {h.patientName} <span className="font-normal text-muted-foreground">· {h.doctorName}</span>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
                    {oldS && <span className={cn(newS && "line-through")}>{oldS}</span>}
                    {oldS && newS && <ArrowRight className="size-3.5" />}
                    {newS && <span className="text-foreground">{newS}</span>}
                  </div>
                  <div className="mt-0.5 text-xs text-muted-foreground">by {h.byName}</div>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </aside>
  );
}
