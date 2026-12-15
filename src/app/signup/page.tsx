import { redirect } from "next/navigation";
import { getSessionUser } from "@/server/session";
import { SignupForm } from "@/components/signup-form";
import { AppHeader } from "@/components/app-header";
import { ClinicIllustration } from "@/components/brand/logo";

export const dynamic = "force-dynamic";

export default async function SignupPage() {
  const user = await getSessionUser();
  if (user) redirect(user.role === "PATIENT" ? "/patient" : "/reception");

  return (
    <>
      <AppHeader />
      <main id="main-content" className="clinic-shell login-page" tabIndex={-1}>
        <div className="login-grid">
          <section id="sign-up" className="login-main" aria-labelledby="signup-title">
            <h1 id="signup-title">Join ShifaCare.</h1>
            <p className="login-intro">Create an account to book and manage visits.</p>
            <SignupForm />
          </section>
          <section className="login-feature" aria-labelledby="signup-feature-heading">
            <div className="login-feature-copy">
              <h2 id="signup-feature-heading">Your clinic.<br />On your schedule.</h2>
              <p>Book, reschedule, or cancel a visit in English or Roman Urdu.</p>
            </div>
            <ClinicIllustration />
          </section>
        </div>
      </main>
    </>
  );
}
