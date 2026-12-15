"use client";

import { useState } from "react";
import { toast } from "sonner";
import { FileText, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateLong } from "@/lib/clinic";
import type { MedicalRecordView } from "@/lib/contracts";
import type { PatientDetailState } from "./use-patient-detail";

const TEXT_FIELDS = [
  { key: "complaint", label: "Complaint", max: 2000, rows: 2 },
  { key: "diagnosis", label: "Diagnosis", max: 2000, rows: 2 },
  { key: "prescription", label: "Prescription", max: 2000, rows: 2 },
  { key: "notes", label: "Notes", max: 4000, rows: 3 },
  { key: "followUp", label: "Follow-up", max: 1000, rows: 2 },
] as const;

const TA = "w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-2 text-base outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm";

function RecordForm({ patientId, clinicDate, onSaved }: { patientId: string; clinicDate: string; onSaved: () => Promise<void> }) {
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const payload: Record<string, string | null> = { patientId, visitDate: String(fd.get("visitDate") || clinicDate) };
    let any = false;
    for (const f of TEXT_FIELDS) {
      const v = String(fd.get(f.key) ?? "").trim();
      payload[f.key] = v || null;
      if (v) any = true;
    }
    if (!any) {
      setErr("Add at least one detail before saving.");
      return;
    }
    setSaving(true);
    setErr(null);
    try {
      const res = await fetch("/api/records", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const b = (await res.json().catch(() => null)) as { error?: string; message?: string } | null;
        setErr(b?.error ?? b?.message ?? "Could not save the record.");
        return;
      }
      toast.success("Record saved. The patient has been notified.");
      form.reset();
      await onSaved();
    } catch {
      setErr("Network error. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-2xl border bg-card p-4 sm:p-5">
      <h3 className="flex items-center gap-2 text-lg font-semibold"><Plus className="size-4" /> New record</h3>
      <div className="space-y-1.5">
        <Label htmlFor="rec-date">Visit date</Label>
        <Input id="rec-date" name="visitDate" type="date" defaultValue={clinicDate} required className="h-11" />
      </div>
      {TEXT_FIELDS.map((f) => (
        <div key={f.key} className="space-y-1.5">
          <Label htmlFor={`rec-${f.key}`}>{f.label}</Label>
          <textarea id={`rec-${f.key}`} name={f.key} rows={f.rows} maxLength={f.max} className={TA} />
        </div>
      ))}
      {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
      <Button type="submit" className="h-11 w-full sm:w-auto sm:px-6" disabled={saving}>{saving ? "Saving…" : "Save record"}</Button>
    </form>
  );
}

function RecordCard({ r }: { r: MedicalRecordView }) {
  const rows: [string, string | null][] = [
    ["Complaint", r.complaint],
    ["Diagnosis", r.diagnosis],
    ["Prescription", r.prescription],
    ["Notes", r.notes],
    ["Follow-up", r.followUp],
  ];
  return (
    <li className="min-w-0 wrap-anywhere rounded-2xl border bg-card p-4 shadow-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="font-semibold">{formatDateLong(r.visitDate)}</span>
        <span className="text-xs text-muted-foreground">{r.authorName || r.doctorName}</span>
      </div>
      <dl className="mt-2 space-y-2">
        {rows.filter(([, v]) => v).map(([k, v]) => (
          <div key={k}>
            <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{k}</dt>
            <dd className="whitespace-pre-wrap text-sm">{v}</dd>
          </div>
        ))}
      </dl>
    </li>
  );
}

export function RecordsSection({ clinicDate, patientId, detail }: { clinicDate: string; patientId: string | null; detail: PatientDetailState }) {
  const d = detail.data;
  return (
    <section id="records" aria-labelledby="records-h" className="scroll-mt-24 space-y-4">
      <div>
        <h2 id="records-h" className="text-2xl font-semibold">Medical records</h2>
        {d && <p className="text-sm text-muted-foreground">{d.patient.name}</p>}
      </div>
      {!patientId ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border bg-card py-10 text-center">
          <FileText className="size-7 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Select a patient above to view or add records.</p>
        </div>
      ) : detail.loading ? (
        <div className="grid gap-3 lg:grid-cols-2"><Skeleton className="h-64 rounded-2xl" /><Skeleton className="h-64 rounded-2xl" /></div>
      ) : detail.error || !d ? (
        <p role="alert" className="rounded-2xl border bg-card p-4 text-sm text-destructive">Could not load records.</p>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <RecordForm patientId={patientId} clinicDate={clinicDate} onSaved={detail.reload} />
          {d.records.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-2xl border bg-card py-10 text-center">
              <FileText className="size-7 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">No records for this patient yet.</p>
            </div>
          ) : (
            <ul className="space-y-3">{d.records.map((r) => <RecordCard key={r.id} r={r} />)}</ul>
          )}
        </div>
      )}
    </section>
  );
}
