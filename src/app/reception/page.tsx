import { redirect } from "next/navigation";
import { getSessionUser } from "@/server/session";
import { clinicNow } from "@/lib/clinic";
import { AppHeader } from "@/components/app-header";
import { ReceptionDashboard } from "@/components/reception/dashboard";

export const dynamic = "force-dynamic";

export default async function ReceptionPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role !== "RECEPTION" && user.role !== "DOCTOR" && user.role !== "ADMIN") redirect("/patient");
  const clinicDate = clinicNow().date;
  return (
    <div className="staff-page">
      <AppHeader user={user} clinicDate={clinicDate} />
      <main id="main-content" className="clinic-shell" tabIndex={-1}>
        <ReceptionDashboard
          canReset={user.role === "RECEPTION" || user.role === "ADMIN"}
          lockedDoctorId={user.role === "DOCTOR" ? (user.doctorId ?? null) : null}
        />
      </main>
    </div>
  );
}
