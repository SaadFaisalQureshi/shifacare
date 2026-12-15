"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AppointmentView, MedicalRecordView, PatientProfile } from "@/lib/contracts";

export interface PatientDetail {
  patient: PatientProfile;
  appointments: AppointmentView[];
  records: MedicalRecordView[];
}

export interface PatientDetailState {
  data: PatientDetail | null;
  loading: boolean;
  error: boolean;
  reload: () => Promise<void>;
}

export function usePatientDetail(patientId: string | null): PatientDetailState {
  const [data, setData] = useState<PatientDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const seq = useRef(0);

  const load = useCallback(async (id: string | null) => {
    const my = ++seq.current;
    if (!id) {
      setData(null);
      setLoading(false);
      setError(false);
      return;
    }
    try {
      const res = await fetch(`/api/patients/${id}`, { cache: "no-store", credentials: "same-origin" });
      if (!res.ok) throw new Error("bad response");
      const d = (await res.json()) as PatientDetail;
      if (my !== seq.current) return;
      setData(d);
      setError(false);
    } catch {
      if (my === seq.current) setError(true);
    } finally {
      if (my === seq.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect */
    setData(null);
    setLoading(!!patientId);
    /* eslint-enable react-hooks/set-state-in-effect */
    void load(patientId);
  }, [patientId, load]);

  const reload = useCallback(() => load(patientId), [load, patientId]);
  return { data, loading, error, reload };
}
