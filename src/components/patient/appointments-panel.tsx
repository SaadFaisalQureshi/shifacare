"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { CalendarDays, ChevronDown, Clock, Stethoscope } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateLong } from "@/lib/clinic";
import type { AppointmentView } from "@/lib/contracts";
import { APPOINTMENTS_REFRESH } from "./events";

export function AppointmentsPanel() {
  const [items, setItems] = useState<AppointmentView[] | null>(null);
  const [error, setError] = useState(false);
  const [open, setOpen] = useState(true);
  const [flash, setFlash] = useState<Set<string>>(new Set());
  const prev = useRef<Map<string, string> | null>(null);

  useEffect(() => {
    if (window.matchMedia("(max-width: 1023px)").matches) setOpen(false);
  }, []);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/appointments/mine", { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const list = (await res.json()) as AppointmentView[];
      const next = new Map(list.map((a) => [a.id, `${a.date}|${a.time}|${a.status}`]));
      if (prev.current) {
        const changed = list.filter((a) => prev.current!.get(a.id) !== next.get(a.id)).map((a) => a.id);
        if (changed.length) {
          setFlash(new Set(changed));
          setTimeout(() => setFlash(new Set()), 3000);
        }
      }
      prev.current = next;
      setItems(list);
      setError(false);
    } catch {
      setError(true);
    }
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, 10_000);
    window.addEventListener(APPOINTMENTS_REFRESH, load);
    return () => {
      clearInterval(id);
      window.removeEventListener(APPOINTMENTS_REFRESH, load);
    };
  }, [load]);

  const booked = items?.filter((a) => a.status === "BOOKED").length ?? 0;

  return (
    <section aria-label="My appointments" className="rounded-2xl border bg-card shadow-sm">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="appt-list"
        className="flex min-h-12 w-full items-center justify-between gap-2 rounded-2xl px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:pointer-events-none"
      >
        <span className="flex items-center gap-2 font-semibold">
          <CalendarDays className="size-4 text-primary" aria-hidden />
          My appointments
          {items && <span className="text-xs font-normal text-muted-foreground">({booked} upcoming)</span>}
        </span>
        <ChevronDown className={`size-4 text-muted-foreground transition-transform lg:hidden ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      <div id="appt-list" className={`${open ? "block" : "hidden"} space-y-2.5 px-4 pb-4 lg:block`}>
        {items === null && !error && (
          <>
            <Skeleton className="h-24 w-full rounded-xl" />
            <Skeleton className="h-24 w-full rounded-xl" />
          </>
        )}
        {error && items === null && <p className="text-sm text-destructive">Could not load appointments. Retrying…</p>}
        {items?.length === 0 && (
          <div className="rounded-xl border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">No appointments yet</div>
        )}
        {items?.map((a) => (
          <article
            key={a.id}
            className={`animate-in fade-in rounded-xl border p-3.5 transition-shadow duration-500 ${flash.has(a.id) ? "ring-2 ring-green-500 bg-green-50 dark:bg-green-950/30 " : ""}${a.status === "CANCELLED" ? "bg-muted/50 opacity-70" : "bg-background"}`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-medium">{a.doctorName}</p>
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Stethoscope className="size-3" aria-hidden />
                  {a.speciality}
                </p>
              </div>
              <Badge variant={a.status === "BOOKED" ? "default" : "secondary"}>{a.status === "BOOKED" ? "Booked" : "Cancelled"}</Badge>
            </div>
            <p className={`mt-2.5 text-sm ${a.status === "CANCELLED" ? "line-through" : ""}`}>{formatDateLong(a.date)}</p>
            <p className="flex items-center gap-1.5 text-sm font-semibold tabular-nums text-primary">
              <Clock className="size-3.5" aria-hidden />
              {a.time}
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}
