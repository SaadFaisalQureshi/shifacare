import { redirect } from "next/navigation";
import { getSessionUser } from "@/server/session";
import { clinicNow } from "@/lib/clinic";
import { AppHeader } from "@/components/app-header";
import { DoctorWorkspace } from "@/components/doctor/workspace";

export const dynamic = "force-dynamic";

export default async function DoctorPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role !== "DOCTOR") redirect("/login");
  const clinicDate = clinicNow().date;
  return (
    <div className="staff-page">
      <AppHeader user={user} clinicDate={clinicDate} />
      <main id="main-content" className="clinic-shell" tabIndex={-1}>
        <DoctorWorkspace doctorName={user.name} clinicDate={clinicDate} />
      </main>
    </div>
  );
}
