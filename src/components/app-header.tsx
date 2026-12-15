import Link from "next/link";
import { CalendarDays, Clock3, FileText, History, LayoutGrid, LogIn, Mail, MapPin, MessageSquare, Users } from "lucide-react";
import { Brand } from "@/components/brand/logo";
import { LogoutButton } from "@/components/logout-button";
import { NotificationCenter } from "@/components/notifications/notification-center";
import { formatDateShort } from "@/lib/clinic";
import type { SessionUser } from "@/lib/contracts";

const ROLE_LABEL = { PATIENT: "Patient", RECEPTION: "Front desk", DOCTOR: "Doctor", ADMIN: "Admin" } as const;

const SIGN_IN_NAV = [
  { id: "sign-in", label: "Sign in", Icon: LogIn },
  { id: "clinic-hours", label: "Clinic hours", Icon: Clock3 },
];
const PATIENT_NAV = [
  { id: "assistant", label: "Assistant", Icon: MessageSquare },
  { id: "appointments", label: "My appointments", Icon: CalendarDays },
];
const STAFF_NAV = [
  { id: "overview", label: "Overview", Icon: LayoutGrid },
  { id: "schedule", label: "Schedule", Icon: CalendarDays },
  { id: "change-history", label: "Change history", Icon: History },
];

const DOCTOR_NAV = [
  { id: "today", label: "Today", Icon: CalendarDays },
  { id: "patients", label: "Patients", Icon: Users },
  { id: "records", label: "Records", Icon: FileText },
];
const ADMIN_NAV = [
  { id: "overview", label: "Overview", Icon: LayoutGrid },
  { id: "users", label: "Users", Icon: Users },
  { id: "emails", label: "Email log", Icon: Mail },
];
const NAV_BY_ROLE = { PATIENT: PATIENT_NAV, RECEPTION: STAFF_NAV, DOCTOR: DOCTOR_NAV, ADMIN: ADMIN_NAV } as const;

export function AppHeader({ user, clinicDate }: { user?: SessionUser; clinicDate?: string }) {
  const links = user ? NAV_BY_ROLE[user.role] : SIGN_IN_NAV;
  return (
    <header className="clinic-header">
      <a className="clinic-skip-link" href="#main-content">Skip to content</a>
      <div className="clinic-header-inner">
        <Link className="clinic-home" href="/" aria-label="ShifaCare home"><Brand /></Link>
        <nav className="clinic-nav" aria-label={user ? "Workspace" : "Clinic"}>
          {links.map(({ id, label, Icon }) => (
            <a key={id} href={`${user ? "" : "/login"}#${id}`}><Icon aria-hidden />{label}</a>
          ))}
        </nav>
        <div className="clinic-header-actions">
          {clinicDate && (
            <time className="clinic-date" dateTime={clinicDate}>
              <CalendarDays aria-hidden />{formatDateShort(clinicDate)} {clinicDate.slice(0, 4)}
            </time>
          )}
          {user ? (
            <>
              <div className="clinic-account">
                <strong>{user.name}</strong>
                <span>{ROLE_LABEL[user.role]}</span>
              </div>
              <NotificationCenter />
              <LogoutButton className="clinic-signout" />
            </>
          ) : (
            <span className="clinic-date"><MapPin aria-hidden />Islamabad</span>
          )}
        </div>
      </div>
    </header>
  );
}
