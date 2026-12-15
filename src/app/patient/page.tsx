import { redirect } from "next/navigation";
import { getSessionUser } from "@/server/session";
import { clinicNow } from "@/lib/clinic";
import { AppHeader } from "@/components/app-header";
import { ClinicIllustration } from "@/components/brand/logo";
import { Chat } from "@/components/patient/chat";
import { AppointmentsPanel } from "@/components/patient/appointments-panel";

export const dynamic = "force-dynamic";

export default async function PatientPage() {
  const user = await getSessionUser();
  if (!user || user.role !== "PATIENT") redirect("/login");
  const { date } = clinicNow();
  const firstName = user.name.split(" ")[0];

  return (
    <>
      <AppHeader user={user} clinicDate={date} />
      <main id="main-content" className="clinic-shell patient-page" tabIndex={-1}>
        <Chat firstName={firstName} />
        <aside className="patient-sidebar">
          <AppointmentsPanel />
          <ClinicIllustration />
        </aside>
      </main>
    </>
  );
}
