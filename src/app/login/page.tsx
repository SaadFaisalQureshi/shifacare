import { redirect } from "next/navigation";
import { getSessionUser } from "@/server/session";
import { LoginForm } from "@/components/login-form";
import { AppHeader } from "@/components/app-header";
import { ClinicIllustration } from "@/components/brand/logo";
import { DAY_NAMES, DOCTORS } from "@/lib/clinic";
import { Clock } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const user = await getSessionUser();
  if (user) redirect(user.role === "PATIENT" ? "/patient" : "/reception");

  return (
    <>
      <AppHeader />
      <main id="main-content" className="clinic-shell login-page" tabIndex={-1}>
        <div className="login-grid">
          <section id="sign-in" className="login-main" aria-labelledby="login-title">
            <h1 id="login-title">Welcome back.</h1>
            <p className="login-intro">Sign in to manage your appointments.</p>
            <LoginForm />
          </section>
          <section className="login-feature" aria-labelledby="login-feature-heading">
            <div className="login-feature-copy">
              <h2 id="login-feature-heading">Your clinic.<br />On your schedule.</h2>
              <p>Book, reschedule, or cancel a visit in English or Roman Urdu.</p>
              <a href="#clinic-hours"><Clock aria-hidden /> View clinic hours</a>
            </div>
            <ClinicIllustration />
          </section>
        </div>
        <section id="clinic-hours" className="clinic-hours" aria-labelledby="clinic-hours-heading">
          <div className="clinic-section-heading">
            <h2 id="clinic-hours-heading">Clinic hours</h2>
            <p>Closed Saturday and Sunday</p>
          </div>
          <ul>
            {DOCTORS.map((doctor) => (
              <li key={doctor.id}>
                <p className="font-bold">{doctor.name}</p>
                <p className="text-sm text-muted-foreground">{doctor.speciality}</p>
                <p className="clinic-hours-time">
                  <Clock aria-hidden />
                  <span>{doctor.workingDays.map((day) => DAY_NAMES[day].slice(0, 3)).join(", ")} · {doctor.start}–{doctor.end}</span>
                </p>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </>
  );
}
