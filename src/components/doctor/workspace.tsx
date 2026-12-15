"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AppointmentView } from "@/lib/contracts";
import { TodaySection } from "./today-section";
import { PatientsSection } from "./patients-section";
import { RecordsSection } from "./records-section";
import { usePatientDetail } from "./use-patient-detail";

function useDoctorAppointments(intervalMs = 8000) {
  const [appointments, setAppointments] = useState<AppointmentView[] | null>(null);
  const [error, setError] = useState(false);
  const seq = useRef(0);

  const refresh = useCallback(async () => {
    const my = ++seq.current;
    try {
      const res = await fetch("/api/reception/appointments", { cache: "no-store", credentials: "same-origin" });
      if (!res.ok) throw new Error("bad response");
      const data = (await res.json()) as AppointmentView[];
      if (my !== seq.current) return;
      setAppointments(data);
      setError(false);
    } catch {
      if (my === seq.current) setError(true);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, intervalMs);
    const onRefresh = () => void refresh();
    window.addEventListener("appointments:refresh", onRefresh);
    return () => {
      clearInterval(t);
      window.removeEventListener("appointments:refresh", onRefresh);
    };
  }, [refresh, intervalMs]);

  return { appointments, error, refresh };
}

export function DoctorWorkspace({ doctorName, clinicDate }: { doctorName: string; clinicDate: string }) {
  const { appointments, error, refresh } = useDoctorAppointments();
  const [patientId, setPatientId] = useState<string | null>(null);
  const detail = usePatientDetail(patientId);

  return (
    <div className="space-y-10 pb-12">
      <TodaySection doctorName={doctorName} clinicDate={clinicDate} appointments={appointments} error={error} onChanged={refresh} onSelectPatient={setPatientId} />
      <PatientsSection appointments={appointments} selectedId={patientId} onSelect={setPatientId} detail={detail} />
      <RecordsSection clinicDate={clinicDate} patientId={patientId} detail={detail} />
    </div>
  );
}
