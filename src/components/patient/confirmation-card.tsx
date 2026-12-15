"use client";
import { useState } from "react";
import { ArrowRight, CalendarCheck2, CalendarX2, CalendarPlus, CheckCircle2, Loader2, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatDateLong } from "@/lib/clinic";
import type { ConfirmResult, ProposalCard, SlotSuggestion } from "@/lib/contracts";
import { SuggestionChips } from "./suggestion-chips";
import { refreshAppointments } from "./events";
import { buildAnnouncement } from "@/lib/announce-text";
import { announce } from "@/lib/voice";

const KIND = { BOOK: "BOOKED", RESCHEDULE: "RESCHEDULED", CANCEL: "CANCELLED" } as const;

/** Speaks the outcome (booked / not booked) in English and Urdu, with a chime. */
function voiceResult(card: ProposalCard, r: ConfirmResult | null) {
  const slot = card.action === "CANCEL" ? card.old : card.new;
  const base = { audience: "patient" as const, doctorId: card.doctorId, date: slot?.date, time: slot?.time, action: card.action };
  if (r && r.ok) announce(buildAnnouncement({ ...base, kind: KIND[card.action] }), "success");
  else announce(buildAnnouncement({ ...base, kind: "FAILED", failCode: r && !r.ok ? r.code : null }), "error");
}

type Phase =
  | { k: "idle" }
  | { k: "loading"; which: "confirm" | "cancel" }
  | { k: "done"; text: string; cancelled?: boolean }
  | { k: "error"; text: string; suggestions: SlotSuggestion[] };

const ACTION = {
  BOOK: { label: "New booking", Icon: CalendarPlus },
  RESCHEDULE: { label: "Reschedule", Icon: CalendarCheck2 },
  CANCEL: { label: "Cancellation", Icon: CalendarX2 },
} as const;

export function ConfirmationCard({
  card,
  superseded,
  handled,
  onResolved,
  onSuggest,
}: {
  card: ProposalCard;
  superseded: boolean;
  handled?: boolean;
  onResolved: (note: string) => void;
  onSuggest: (text: string) => void;
}) {
  const [phase, setPhase] = useState<Phase>({ k: "idle" });
  const { label, Icon } = ACTION[card.action];
  const loading = phase.k === "loading";
  const locked = superseded || phase.k === "done" || loading;

  async function run(which: "confirm" | "cancel") {
    setPhase({ k: "loading", which });
    try {
      const res = await fetch(`/api/proposals/${encodeURIComponent(card.proposalId)}/${which}`, { method: "POST" });
      const data = (await res.json().catch(() => null)) as ConfirmResult | { ok: true } | null;
      if (which === "cancel") {
        if (data && data.ok) {
          setPhase({ k: "done", text: "Okay, nothing was changed.", cancelled: true });
          onResolved("No problem, I haven't changed anything.");
        } else setPhase({ k: "error", text: (data as { message?: string } | null)?.message ?? "Could not cancel this request.", suggestions: [] });
        return;
      }
      const r = data as ConfirmResult | null;
      voiceResult(card, r);
      if (r && r.ok) {
        setPhase({ k: "done", text: r.message });
        toast.success(r.message);
        onResolved(`Done. ${r.message}`);
      } else {
        toast.error(r && r.ok === false ? r.message : "Something went wrong.");
        setPhase({
          k: "error",
          text: r && r.ok === false ? r.message : "Something went wrong. Please try again.",
          suggestions: r && r.ok === false ? r.suggestions ?? [] : [],
        });
      }
      refreshAppointments();
    } catch {
      setPhase({ k: "error", text: "Network problem. Please try again.", suggestions: [] });
    }
  }

  return (
    <div
      className={`animate-in fade-in slide-in-from-bottom-2 mt-2 w-full max-w-md overflow-hidden rounded-2xl border bg-card shadow-sm duration-300 ${
        phase.k === "done" ? "ring-2 ring-green-500/60 " : ""
      }${
        locked && phase.k !== "done" && !loading ? "opacity-60" : ""
      }`}
      role="group"
      aria-label={`${label} confirmation`}
    >
      <div className="flex items-center justify-between gap-2 border-b bg-primary/5 px-4 py-2.5">
        <Badge className="gap-1.5">
          <Icon className="size-3.5" aria-hidden />
          {label}
        </Badge>
        <span className="text-sm font-medium text-foreground">{card.doctorName}</span>
      </div>
      <div className="space-y-3 px-4 py-3.5">
        <div className="flex flex-col gap-2 text-sm sm:flex-row sm:items-center">
          {card.old && (
            <div className={`rounded-lg bg-muted px-3 py-2 ${card.new ? "text-muted-foreground line-through" : "font-medium"}`}>
              {formatDateLong(card.old.date)}
              <div className="tabular-nums">{card.old.time}</div>
            </div>
          )}
          {card.old && card.new && (
            <ArrowRight className="size-4 shrink-0 rotate-90 self-center text-muted-foreground sm:rotate-0" aria-hidden />
          )}
          {card.new && (
            <div className="rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 font-semibold text-foreground">
              {formatDateLong(card.new.date)}
              <div className="tabular-nums">{card.new.time}</div>
            </div>
          )}
        </div>
        <p className="text-sm text-muted-foreground">{card.summary}</p>

        {phase.k === "done" && (
          <p className="flex items-start gap-2 rounded-lg bg-green-50 px-3 py-2 text-sm font-medium text-green-700 dark:bg-green-950/40 dark:text-green-400" role="status">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
            {phase.text}
          </p>
        )}
        {phase.k === "error" && (
          <div role="alert">
            <p className="flex items-start gap-2 text-sm font-medium text-destructive">
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
              {phase.text}
            </p>
            <SuggestionChips suggestions={phase.suggestions} onPick={onSuggest} />
          </div>
        )}
        {superseded && phase.k !== "done" && <p className="text-xs font-medium text-muted-foreground">{handled ? "Handled" : "Replaced by a newer request"}</p>}

        <div className="flex gap-2 pt-1">
          <Button className="h-10 flex-1 active:scale-[0.98]" disabled={locked} onClick={() => run("confirm")} aria-label="Confirm this change">
            {loading && phase.which === "confirm" ? <Loader2 className="animate-spin" aria-hidden /> : null}
            Confirm
          </Button>
          <Button
            variant="outline"
            className="h-10 flex-1 active:scale-[0.98]"
            disabled={locked}
            onClick={() => run("cancel")}
            aria-label="Dismiss this change"
          >
            {loading && phase.which === "cancel" ? <Loader2 className="animate-spin" aria-hidden /> : null}
            Cancel
          </Button>
        </div>
      </div>
    </div>
  );
}
