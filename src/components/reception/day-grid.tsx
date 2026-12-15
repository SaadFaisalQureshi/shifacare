import { DOCTORS, formatDateLong, slotTimes, weekday } from "@/lib/clinic";
import type { AppointmentView } from "@/lib/contracts";
import { cn } from "@/lib/utils";

/** Free vs booked slots per doctor for a selected date. */
export function DayGrid({ appointments, doctorId, date }: { appointments: AppointmentView[] | null; doctorId: string; date: string }) {
  if (!date || !appointments) return null;
  const wd = weekday(date);
  const doctors = DOCTORS.filter((d) => (!doctorId || d.id === doctorId) && d.workingDays.includes(wd));
  return (
    <div className="rounded-2xl border bg-card p-4 shadow-sm">
      <h2 className="font-semibold">Day grid · {formatDateLong(date)}</h2>
      {doctors.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">No doctors are working on this day.</p>
      ) : (
        <div className="mt-3 space-y-4">
          {doctors.map((d) => (
            <div key={d.id}>
              <div className="mb-1.5 text-sm font-medium">
                {d.name} <span className="font-normal text-muted-foreground">· {d.speciality}</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {slotTimes(d).map((t) => {
                  const a = appointments.find((x) => x.doctorId === d.id && x.date === date && x.time === t && x.status === "BOOKED");
                  return (
                    <span
                      key={t}
                      title={a ? a.patientName : "Free"}
                      className={cn(
                        "rounded-lg border px-2.5 py-1 text-xs tabular-nums",
                        a ? "border-primary bg-primary text-primary-foreground" : "bg-secondary/60 text-secondary-foreground",
                      )}
                    >
                      {t}
                      {a && <span className="ml-1 opacity-85">· {a.patientName.split(" ")[0]}</span>}
                    </span>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
