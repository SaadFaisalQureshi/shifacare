import { redirect } from "next/navigation";
import { getSessionUser } from "@/server/session";
import { LoginForm } from "@/components/login-form";
import { ClinicCover } from "@/components/brand/logo";
import { DAY_NAMES, DOCTORS } from "@/lib/clinic";
import { Clock } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const user = await getSessionUser();
  if (user) redirect(user.role === "PATIENT" ? "/patient" : "/reception");

  return (
    <main className="clinic-foldout login-foldout">
      <ClinicCover />
      <section className="login-main paper-blue paper-fold">
        <h1>Welcome<br />back.</h1>
        <p className="login-intro">Sign in to manage your appointments.</p>
        <LoginForm />
      </section>
      <section className="clinic-hours paper-coral paper-fold" aria-labelledby="clinic-hours-heading">
        <h2 id="clinic-hours-heading">Clinic hours</h2>
        <ul>
          {DOCTORS.map((doctor) => (
            <li key={doctor.id}>
              <p className="font-bold">{doctor.name}</p>
              <p className="text-sm">{doctor.speciality}</p>
              <p className="mt-2 flex items-center gap-2 text-sm">
                <Clock className="size-4 shrink-0" aria-hidden />
                <span>{doctor.workingDays.map((day) => DAY_NAMES[day].slice(0, 3)).join(", ")} · {doctor.start}–{doctor.end}</span>
              </p>
            </li>
          ))}
        </ul>
        <p className="mt-5 text-sm">Closed Saturday and Sunday</p>
      </section>
    </main>
  );
}
