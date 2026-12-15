"use client";

import { useEffect, useMemo, useState } from "react";
import { Search, Users } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateShort } from "@/lib/clinic";
import type { AppointmentView, PatientProfile } from "@/lib/contracts";
import { cn } from "@/lib/utils";
import { ApptStatusBadge } from "./status-badge";
import type { PatientDetailState } from "./use-patient-detail";

interface Row {
  id: string;
  name: string;
  detail: string;
}

function useSearch(q: string) {
  const [results, setResults] = useState<PatientProfile[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    const term = q.trim();
    /* eslint-disable react-hooks/set-state-in-effect */
    if (term.length < 2) {
      setResults(null);
      setError(false);
      return;
    }
    /* eslint-enable react-hooks/set-state-in-effect */
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/patients?q=${encodeURIComponent(term)}`, { signal: ctrl.signal, credentials: "same-origin", cache: "no-store" });
        if (!res.ok) throw new Error("bad");
        setResults((await res.json()) as PatientProfile[]);
        setError(false);
      } catch {
        if (!ctrl.signal.aborted) setError(true);
      }
    }, 250);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);
  return { results, error };
}

function Field({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="wrap-anywhere text-sm">{value || <span className="text-muted-foreground">Not recorded</span>}</dd>
    </div>
  );
}

export function PatientsSection({
  appointments,
  selectedId,
  onSelect,
  detail,
}: {
  appointments: AppointmentView[] | null;
  selectedId: string | null;
  onSelect: (id: string) => void;
  detail: PatientDetailState;
}) {
  const [q, setQ] = useState("");
  const { results, error: searchError } = useSearch(q);

  const mine = useMemo<Row[]>(() => {
    const map = new Map<string, { name: string; last: string; n: number }>();
    for (const a of appointments ?? []) {
      const cur = map.get(a.patientId);
      if (!cur) map.set(a.patientId, { name: a.patientName, last: a.date, n: 1 });
      else {
        cur.n += 1;
        if (a.date > cur.last) cur.last = a.date;
      }
    }
    return [...map.entries()]
      .map(([id, v]) => ({ id, name: v.name, detail: `${v.n} visit${v.n === 1 ? "" : "s"} · last ${formatDateShort(v.last)}` }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [appointments]);

  const searching = q.trim().length >= 2;
  const rows: Row[] | null = searching ? (results ? results.map((p) => ({ id: p.id, name: p.name, detail: p.email })) : null) : appointments ? mine : null;
  const d = detail.data;

  return (
    <section id="patients" aria-labelledby="patients-h" className="scroll-mt-24 space-y-4">
      <h2 id="patients-h" className="text-2xl font-semibold">Patients</h2>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
        <div className="space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input aria-label="Search patients" placeholder="Search all patients…" value={q} onChange={(e) => setQ(e.target.value)} className="h-11 pl-9" />
          </div>
          {searchError && searching && <p role="alert" className="text-sm text-destructive">Search failed. Try again.</p>}
          <div className="rounded-2xl border bg-card p-2">
            <p className="px-2 pb-1 pt-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">{searching ? "Search results" : "Your patients"}</p>
            {!rows ? (
              <div className="space-y-2 p-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-11 w-full" />)}</div>
            ) : rows.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-8 text-center text-sm text-muted-foreground">
                <Users className="size-6" />
                {searching ? "No patients match." : "No patients yet."}
              </div>
            ) : (
              <ul className="max-h-96 overflow-y-auto">
                {rows.map((r) => (
                  <li key={r.id}>
                    <button
                      type="button"
                      onClick={() => onSelect(r.id)}
                      aria-pressed={r.id === selectedId}
                      className={cn("flex min-h-11 w-full flex-col rounded-xl px-3 py-2 text-left transition-colors hover:bg-muted", r.id === selectedId && "bg-primary/10")}
                    >
                      <span className="wrap-anywhere text-sm font-medium">{r.name}</span>
                      <span className="wrap-anywhere text-xs text-muted-foreground">{r.detail}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="min-w-0 rounded-2xl border bg-card p-4 sm:p-5">
          {!selectedId ? (
            <p className="py-10 text-center text-sm text-muted-foreground">Select a patient to see their profile and history.</p>
          ) : detail.loading ? (
            <div className="space-y-3"><Skeleton className="h-7 w-48" /><Skeleton className="h-24 w-full" /><Skeleton className="h-24 w-full" /></div>
          ) : detail.error || !d ? (
            <p role="alert" className="py-6 text-sm text-destructive">Could not load this patient.</p>
          ) : (
            <div className="space-y-5">
              <div>
                <h3 className="wrap-anywhere text-xl font-semibold">{d.patient.name}</h3>
                <p className="wrap-anywhere text-sm text-muted-foreground">{d.patient.email}</p>
              </div>
              <dl className="grid gap-3 sm:grid-cols-2">
                <Field label="Phone" value={d.patient.phone} />
                <Field label="Date of birth" value={d.patient.dateOfBirth} />
                <Field label="Gender" value={d.patient.gender} />
                <Field label="Emergency contact" value={d.patient.emergencyContact} />
                <Field label="Blood group" value={d.patient.bloodGroup} />
                <Field label="Allergies" value={d.patient.allergies} />
                <Field label="Conditions" value={d.patient.conditions} />
                <Field label="Medications" value={d.patient.medications} />
              </dl>
              <div>
                <h4 className="mb-2 text-sm font-semibold">Appointment history</h4>
                {d.appointments.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No appointments.</p>
                ) : (
                  <ul className="divide-y rounded-xl border">
                    {[...d.appointments].sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time)).map((a) => (
                      <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm">
                        <span className="min-w-0">
                          <span className="font-medium tabular-nums">{formatDateShort(a.date)} · {a.time}</span>
                          <span className="text-muted-foreground"> · {a.doctorName}</span>
                        </span>
                        <ApptStatusBadge status={a.status} />
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
