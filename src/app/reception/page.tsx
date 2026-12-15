import { redirect } from "next/navigation";
import { getSessionUser } from "@/server/session";
import { clinicNow } from "@/lib/clinic";
import { AppHeader } from "@/components/app-header";
import { ReceptionDashboard } from "@/components/reception/dashboard";

export const dynamic = "force-dynamic";

export default async function ReceptionPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role !== "RECEPTION" && user.role !== "DOCTOR") redirect("/patient");
  const clinicDate = clinicNow().date;
  return (
    <div className="staff-page">
      <AppHeader user={user} clinicDate={clinicDate} />
      <main>
        <ReceptionDashboard
          canReset={user.role === "RECEPTION"}
          lockedDoctorId={user.role === "DOCTOR" ? (user.doctorId ?? null) : null}
        />
      </main>
    </div>
  );
}
