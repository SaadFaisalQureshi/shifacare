import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex size-[1.47em] shrink-0 items-center justify-center",
        className,
      )}
      aria-hidden
    >
      <svg viewBox="0 0 40 40" className="size-full" fill="currentColor">
        <path d="M14 0h11v9c0 3-2 5-5 5h-6zM0 14h14v5c0 4-3 6-6 6H0zM40 14H31c-4 0-6 3-6 6v5h15zM14 40v-9c0-4 3-6 6-6h5v8c0 4-3 7-7 7z" />
      </svg>
    </span>
  );
}

export function Brand({ className, location }: { className?: string; location?: boolean }) {
  return (
    <span className={cn("clinic-brand", className)}>
      <LogoMark />
      <span className="clinic-wordmark">
        <strong>ShifaCare</strong>
        <span>Family Clinic</span>
      </span>
      {location && <span className="clinic-location">Islamabad</span>}
    </span>
  );
}

export function ClinicCover() {
  return (
    <div className="clinic-cover paper-cream">
      <Brand location />
      <div className="clinic-art" aria-hidden="true" />
    </div>
  );
}
