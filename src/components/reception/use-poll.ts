"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AppointmentView, ChangeLogView } from "@/lib/contracts";

export function useReceptionData(doctorId: string, date: string, intervalMs = 5000) {
  const [appointments, setAppointments] = useState<AppointmentView[] | null>(null);
  const [history, setHistory] = useState<ChangeLogView[] | null>(null);
  const [error, setError] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const seq = useRef(0);

  const refresh = useCallback(async () => {
    const my = ++seq.current;
    setRefreshing(true);
    try {
      const qs = new URLSearchParams();
      if (doctorId) qs.set("doctorId", doctorId);
      if (date) qs.set("date", date);
      const [a, h] = await Promise.all([
        fetch(`/api/reception/appointments?${qs}`, { cache: "no-store" }),
        fetch("/api/reception/history", { cache: "no-store" }),
      ]);
      if (!a.ok || !h.ok) throw new Error("bad response");
      const [ad, hd] = await Promise.all([a.json(), h.json()]);
      if (my !== seq.current) return;
      setAppointments(ad as AppointmentView[]);
      setHistory(hd as ChangeLogView[]);
      setUpdatedAt(Date.now());
      setError(false);
    } catch {
      if (my === seq.current) setError(true);
    } finally {
      if (my === seq.current) setRefreshing(false);
    }
  }, [doctorId, date]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, intervalMs);
    return () => clearInterval(t);
  }, [refresh, intervalMs]);

  return { appointments, history, error, updatedAt, refreshing, refresh };
}
