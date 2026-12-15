"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Loader2, RefreshCw, RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DOCTORS } from "@/lib/clinic";
import { useReceptionData } from "./use-poll";
import { StatTiles } from "./stat-tiles";
import { AppointmentsTable } from "./appointments-table";
import { HistoryPanel } from "./history-panel";
import { DayGrid } from "./day-grid";

const selectCls =
  "min-w-0 rounded-lg border border-input bg-card px-3 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60";

function ago(updatedAt: number | null, now: number) {
  if (!updatedAt) return "Loading…";
  const s = Math.max(0, Math.round((now - updatedAt) / 1000));
  return s < 3 ? "Updated just now" : `Updated ${s}s ago`;
}

export function ReceptionDashboard({
  canReset,
  lockedDoctorId,
}: {
  canReset: boolean;
  lockedDoctorId: string | null;
}) {
  const [doctorId, setDoctorId] = useState(lockedDoctorId ?? "");
  const [date, setDate] = useState("");
  const { appointments, history, error, updatedAt, refreshing, refresh } = useReceptionData(doctorId, date);
  const [now, setNow] = useState(() => Date.now());
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // Highlight rows/entries that appear after the first load.
  const seenAppts = useRef<Map<string, string> | null>(null);
  const seenHist = useRef<Set<string> | null>(null);
  const [freshAppts, setFreshAppts] = useState<Set<string>>(new Set());
  const [freshHist, setFreshHist] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!appointments) return;
    const prev = seenAppts.current;
    const next = new Map(appointments.map((a) => [a.id, a.updatedAt]));
    if (prev) {
      const changed = appointments.filter((a) => prev.get(a.id) !== a.updatedAt).map((a) => a.id);
      if (changed.length) {
        setFreshAppts(new Set(changed));
        setTimeout(() => setFreshAppts(new Set()), 2600);
      }
    }
    seenAppts.current = next;
  }, [appointments]);

  useEffect(() => {
    if (!history) return;
    const prev = seenHist.current;
    if (prev) {
      const added = history.filter((h) => !prev.has(h.id)).map((h) => h.id);
      if (added.length) {
        setFreshHist(new Set(added));
        setTimeout(() => setFreshHist(new Set()), 2600);
      }
    }
    seenHist.current = new Set(history.map((h) => h.id));
  }, [history]);

  const visibleHistory = useMemo(
    () => (lockedDoctorId && history ? history.filter((h) => h.doctorName === DOCTORS.find((d) => d.id === lockedDoctorId)?.name) : history),
    [history, lockedDoctorId],
  );

  async function reset() {
    setResetting(true);
    try {
      const res = await fetch("/api/reception/reset", { method: "POST" });
      if (!res.ok) throw new Error();
      toast.success("Demo data restored");
      setConfirmOpen(false);
      seenAppts.current = null;
      seenHist.current = null;
      await refresh();
    } catch {
      toast.error("Could not reset demo data");
    } finally {
      setResetting(false);
    }
  }

  const filtered = !!date || (!lockedDoctorId && !!doctorId);

  return (
    <div className="staff-dashboard">
      <div id="overview" className="staff-hero">
        <div>
          <h1>{lockedDoctorId ? "My schedule" : "Reception desk"}</h1>
          <p>Live appointments and schedule changes.</p>
        </div>
        <div className="staff-actions">
          <span className="staff-poll-status" data-error={error} role={error ? "status" : undefined}>
            {error ? "Connection problem, retrying…" : ago(updatedAt, now)}
          </span>
          <Button variant="outline" size="sm" onClick={() => void refresh()} aria-label="Refresh">
            <RefreshCw className={refreshing ? "animate-spin" : ""} />
            Refresh
          </Button>
          {canReset && (
            <Button variant="destructive" size="sm" className="staff-reset" onClick={() => setConfirmOpen(true)}>
              <RotateCcw />
              Reset demo data
            </Button>
          )}
        </div>
      </div>

      <StatTiles appointments={appointments} history={visibleHistory} doctorId={lockedDoctorId} />

      <div className="staff-schedule">
        <section id="schedule" className="min-w-0 space-y-4" aria-labelledby="staff-schedule-title">
          <h2 id="staff-schedule-title" className="staff-schedule-title">Appointments</h2>
          <div className="staff-filters rounded-2xl border bg-card p-3 shadow-sm">
            <label>
              Doctor
              <select className={selectCls} value={doctorId} disabled={!!lockedDoctorId} onChange={(e) => setDoctorId(e.target.value)}>
                <option value="">All doctors</option>
                {DOCTORS.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Date
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
            {filtered && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setDate("");
                  if (!lockedDoctorId) setDoctorId("");
                }}
              >
                <X />
                Clear filters
              </Button>
            )}
            <span className="staff-filter-count text-xs text-muted-foreground">
              {appointments ? `${appointments.length} appointment${appointments.length === 1 ? "" : "s"}` : ""}
            </span>
          </div>
          <AppointmentsTable appointments={appointments} error={error} fresh={freshAppts} />
          <DayGrid appointments={appointments} doctorId={doctorId} date={date} />
        </section>
        <HistoryPanel history={visibleHistory} fresh={freshHist} />
      </div>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset demo data?</DialogTitle>
            <DialogDescription>
              This deletes all appointment changes, pending proposals and chats, then restores the original seeded schedule.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOpen(false)} disabled={resetting}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={reset} disabled={resetting}>
              {resetting ? <Loader2 className="animate-spin" /> : <RotateCcw />}
              Yes, reset
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
