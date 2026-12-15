import { redirect } from "next/navigation";
import { getSessionUser } from "@/server/session";
import { clinicNow } from "@/lib/clinic";
import { formatClinicDate } from "@/components/app-header";
import { ClinicCover } from "@/components/brand/logo";
import { LogoutButton } from "@/components/logout-button";
import { Chat } from "@/components/patient/chat";
import { AppointmentsPanel } from "@/components/patient/appointments-panel";

export const dynamic = "force-dynamic";

export default async function PatientPage() {
  const user = await getSessionUser();
  if (!user || user.role !== "PATIENT") redirect("/login");
  const { date } = clinicNow();
  const firstName = user.name.split(" ")[0];

  return (
    <main className="clinic-foldout patient-foldout">
      <ClinicCover />
      <div className="patient-assistant paper-blue paper-fold">
        <header className="patient-toolbar">
          <time dateTime={date}>{formatClinicDate(date)}</time>
          <LogoutButton className="paper-signout" />
        </header>
        <Chat firstName={firstName} />
      </div>
      <aside className="patient-appointments paper-coral paper-fold">
        <AppointmentsPanel />
      </aside>
    </main>
  );
}
