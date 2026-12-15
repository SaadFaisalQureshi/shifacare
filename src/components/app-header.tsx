import { CalendarDays } from "lucide-react";
import { Brand } from "@/components/brand/logo";
import { LogoutButton } from "@/components/logout-button";
import { Badge } from "@/components/ui/badge";
import { DAY_NAMES, formatDateShort, weekday } from "@/lib/clinic";
import type { SessionUser } from "@/lib/contracts";

const ROLE_LABEL = { PATIENT: "Patient", RECEPTION: "Reception", DOCTOR: "Doctor" } as const;

/** "Tue 15 Dec 2026" */
export function formatClinicDate(date: string) {
  return `${DAY_NAMES[weekday(date)].slice(0, 3)} ${formatDateShort(date).split(" ").slice(1).join(" ")} ${date.slice(0, 4)}`;
}

export function AppHeader({ user, clinicDate }: { user: SessionUser; clinicDate: string }) {
  return (
    <header className="sticky top-0 z-30 border-b bg-background/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-6">
        <Brand />
        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          <span className="hidden items-center gap-1.5 rounded-full border bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground sm:inline-flex">
            <CalendarDays className="size-3.5" />
            Clinic date: {formatClinicDate(clinicDate)}
          </span>
          <div className="hidden text-right leading-tight md:block">
            <div className="text-sm font-medium">{user.name}</div>
          </div>
          <Badge variant="secondary">{ROLE_LABEL[user.role]}</Badge>
          <LogoutButton />
        </div>
      </div>
      <div className="flex items-center justify-center gap-1.5 border-t bg-secondary/60 py-1 text-[11px] font-medium text-secondary-foreground sm:hidden">
        <CalendarDays className="size-3" />
        Clinic date: {formatClinicDate(clinicDate)}
      </div>
    </header>
  );
}
