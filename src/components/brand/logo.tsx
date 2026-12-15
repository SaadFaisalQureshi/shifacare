import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm",
        className,
      )}
      aria-hidden
    >
      <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
        <path d="M12 5v14M5 12h14" />
      </svg>
    </span>
  );
}

export function Brand({ className, light }: { className?: string; light?: boolean }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <LogoMark className={light ? "bg-white/15 text-white" : undefined} />
      <span className="leading-tight">
        <span className="block text-base font-semibold tracking-tight">ShifaCare</span>
        <span className={cn("block text-[11px]", light ? "text-white/70" : "text-muted-foreground")}>Family Clinic</span>
      </span>
    </span>
  );
}
