import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export const cardCls = "rounded-[1.4rem] border border-border bg-card p-4 shadow-sm sm:p-6";
export const fieldCls =
  "h-11 w-full min-w-0 rounded-xl border border-input bg-background px-3 text-base text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 disabled:opacity-60 sm:text-sm";

export function SectionHeader({ id, title, hint, action }: { id: string; title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h2 id={id} className="text-xl font-semibold text-[var(--clinic-ink)] sm:text-2xl">
          {title}
        </h2>
        {hint ? <p className="mt-1 text-sm text-muted-foreground">{hint}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function StatusMessage({ children, tone = "muted" }: { children: ReactNode; tone?: "muted" | "error" }) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "rounded-xl border border-dashed px-4 py-8 text-center text-sm",
        tone === "error" ? "border-destructive/40 bg-destructive/5 text-destructive" : "border-border text-muted-foreground",
      )}
    >
      {children}
    </p>
  );
}

export function formatWhen(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}
