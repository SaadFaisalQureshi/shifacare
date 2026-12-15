import { redirect } from "next/navigation";
import { getSessionUser } from "@/server/session";
import { LoginForm } from "@/components/login-form";
import { Brand } from "@/components/brand/logo";
import { DAY_NAMES, DOCTORS } from "@/lib/clinic";
import { Clock, MapPin } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const user = await getSessionUser();
  if (user) redirect(user.role === "PATIENT" ? "/patient" : "/reception");

  return (
    <main className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <section className="relative hidden flex-col justify-between overflow-hidden bg-primary p-12 text-primary-foreground lg:flex">
        <div className="pointer-events-none absolute -right-24 -top-24 size-96 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-32 -left-16 size-96 rounded-full bg-emerald-200/15 blur-3xl" />
        <Brand light className="relative" />
        <div className="relative fade-up space-y-8">
          <div>
            <h1 className="text-4xl font-semibold leading-tight tracking-tight">
              Care that fits
              <br />
              your day.
            </h1>
            <p className="mt-3 max-w-md text-white/80">
              Book, reschedule or cancel with our AI assistant, in English or Roman Urdu. The reception desk sees every change instantly.
            </p>
          </div>
          <ul className="grid gap-3">
            {DOCTORS.map((d) => (
              <li key={d.id} className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-medium">{d.name}</span>
                  <span className="text-xs text-white/75">{d.speciality}</span>
                </div>
                <div className="mt-1 flex items-center gap-1.5 text-sm text-white/80">
                  <Clock className="size-3.5" />
                  {d.workingDays.map((w) => DAY_NAMES[w].slice(0, 3)).join(", ")} · {d.start}–{d.end}
                </div>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative flex items-center gap-1.5 text-sm text-white/75">
          <MapPin className="size-4" />
          ShifaCare Family Clinic, Islamabad · Closed Sat & Sun
        </p>
      </section>
      <section className="flex flex-col items-center justify-center bg-background px-5 py-10">
        <Brand className="mb-8 lg:hidden" />
        <LoginForm />
      </section>
    </main>
  );
}
