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
  const [open, setOpen] = useState(false);
  const [flash, setFlash] = useState<Set<string>>(new Set());
  const prev = useRef<Map<string, string> | null>(null);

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

  useEffect(() => {
    const revealFromNavigation = () => {
      if (location.hash === "#appointments") setOpen(true);
    };
    const initialFrame = requestAnimationFrame(revealFromNavigation);
    window.addEventListener("hashchange", revealFromNavigation);
    return () => {
      cancelAnimationFrame(initialFrame);
      window.removeEventListener("hashchange", revealFromNavigation);
    };
  }, []);

  const booked = items?.filter((a) => a.status === "BOOKED").length ?? 0;
  const summary = items && (booked ? `${booked} upcoming` : "No visits booked");

  return (
    <section id="appointments" className="patient-appointments" aria-labelledby="appointments-heading">
      <div className="appointment-panel-icon"><CalendarDays aria-hidden /></div>
      <h2 id="appointments-heading" className="appointments-heading">
        <span>My appointments</span>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-labelledby="appointments-toggle-label"
          aria-describedby={summary ? "appointments-summary" : undefined}
          aria-expanded={open}
          aria-controls="appt-list"
        >
          <span>
            <span id="appointments-toggle-label">My appointments</span>
            {summary && <span id="appointments-summary">{summary}</span>}
          </span>
          <ChevronDown className={`size-5 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
        </button>
      </h2>
      <div id="appt-list" className="appointment-list" data-open={open}>
        {items === null && !error && (
          <>
            <Skeleton className="h-24 w-full rounded-xl" />
            <Skeleton className="h-24 w-full rounded-xl" />
          </>
        )}
        {error && items === null && <p className="text-sm text-destructive">Could not load appointments. Retrying…</p>}
        {booked > 0 && <p className="appointment-count">{summary}</p>}
        {items?.length === 0 && (
          <div className="appointment-empty">
            <p className="font-semibold">No visits booked</p>
            <p>New bookings will appear here.</p>
          </div>
        )}
        {items?.map((a) => (
          <article
            key={a.id}
            className={`animate-in fade-in rounded-xl border p-3.5 transition-shadow duration-500 ${flash.has(a.id) ? "ring-2 ring-green-500 bg-green-50 dark:bg-green-950/30 " : ""}${a.status === "CANCELLED" ? "bg-muted/50 opacity-70" : "bg-background"}`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="wrap-anywhere font-medium">{a.doctorName}</p>
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Stethoscope className="size-3 shrink-0" aria-hidden />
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
