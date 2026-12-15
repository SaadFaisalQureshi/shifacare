import { CalendarDays } from "lucide-react";
import { Brand } from "@/components/brand/logo";
import { LogoutButton } from "@/components/logout-button";
import { NotificationCenter } from "@/components/notifications/notification-center";
import { Badge } from "@/components/ui/badge";
import { DAY_NAMES, formatDateShort, weekday } from "@/lib/clinic";
import type { SessionUser } from "@/lib/contracts";

const ROLE_LABEL = { PATIENT: "Patient", RECEPTION: "Front desk", DOCTOR: "Doctor", ADMIN: "Admin" } as const;

/** "Tue 15 Dec 2026" */
export function formatClinicDate(date: string) {
  return `${DAY_NAMES[weekday(date)].slice(0, 3)} ${formatDateShort(date).split(" ").slice(1).join(" ")} ${date.slice(0, 4)}`;
}

export function AppHeader({ user, clinicDate }: { user: SessionUser; clinicDate: string }) {
  return (
    <header className="staff-header paper-cream">
      <div className="staff-header-inner">
        <Brand location />
        <div className="staff-account">
          <span className="hidden items-center gap-1.5 rounded-full border bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground sm:inline-flex">
            <CalendarDays className="size-3.5" />
            Clinic date: {formatClinicDate(clinicDate)}
          </span>
          <div className="hidden text-right leading-tight md:block">
            <div className="text-sm font-medium">{user.name}</div>
          </div>
          <Badge variant="secondary">{ROLE_LABEL[user.role]}</Badge>
          <NotificationCenter />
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
