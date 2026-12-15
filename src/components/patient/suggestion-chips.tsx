"use client";
import { CalendarClock } from "lucide-react";
import { formatDateLong, getDoctor } from "@/lib/clinic";
import type { SlotSuggestion } from "@/lib/contracts";

export function suggestionMessage(s: SlotSuggestion): string {
  const doc = getDoctor(s.doctorId)?.shortName ?? "the doctor";
  return `Yes, ${doc} on ${formatDateLong(s.date)} at ${s.time} please`;
}

export function SuggestionChips({
  suggestions,
  onPick,
  disabled,
}: {
  suggestions: SlotSuggestion[];
  onPick: (text: string) => void;
  disabled?: boolean;
}) {
  if (!suggestions?.length) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Suggested times">
      {suggestions.map((s) => (
        <button
          key={`${s.doctorId}-${s.date}-${s.time}`}
          type="button"
          disabled={disabled}
          onClick={() => onPick(suggestionMessage(s))}
          aria-label={`Choose ${getDoctor(s.doctorId)?.shortName ?? ""} ${s.label}`}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-primary/30 bg-primary/5 px-3.5 text-sm font-medium text-primary transition hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50"
        >
          <CalendarClock className="size-3.5" aria-hidden />
          {getDoctor(s.doctorId)?.shortName} · {s.label}
        </button>
      ))}
    </div>
  );
}
