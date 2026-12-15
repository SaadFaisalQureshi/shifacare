import { redirect } from "next/navigation";
import { getSessionUser } from "@/server/session";
import { clinicNow } from "@/lib/clinic";
import { homeFor } from "@/lib/home";
import { AppHeader } from "@/components/app-header";
import { AdminDashboard } from "@/components/admin/dashboard";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role !== "ADMIN") redirect(homeFor(user.role));
  const clinicDate = clinicNow().date;
  return (
    <div className="staff-page">
      <AppHeader user={user} clinicDate={clinicDate} />
      <main id="main-content" className="clinic-shell" tabIndex={-1}>
        <AdminDashboard currentUserId={user.id} />
      </main>
    </div>
  );
}
