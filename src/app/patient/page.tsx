import { redirect } from "next/navigation";
import { getSessionUser } from "@/server/session";
import { clinicNow } from "@/lib/clinic";
import { AppHeader } from "@/components/app-header";
import { Chat } from "@/components/patient/chat";
import { AppointmentsPanel } from "@/components/patient/appointments-panel";

export const dynamic = "force-dynamic";

export default async function PatientPage() {
  const user = await getSessionUser();
  if (!user || user.role !== "PATIENT") redirect("/login");
  const { date } = clinicNow();
  const firstName = user.name.split(" ")[0];

  return (
    <div className="min-h-dvh bg-gradient-to-b from-primary/5 via-background to-background">
      <AppHeader user={user} clinicDate={date} />
      <main className="mx-auto grid w-full max-w-6xl gap-4 px-3 py-4 sm:px-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="order-2 min-w-0 lg:order-1">
          <Chat firstName={firstName} />
        </div>
        <aside className="order-1 lg:order-2">
          <AppointmentsPanel />
        </aside>
      </main>
    </div>
  );
}
