"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, CircleAlert, CircleCheck, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type Role = "PATIENT" | "DOCTOR";

export function SignupForm() {
  const router = useRouter();
  const [role, setRole] = useState<Role>("PATIENT");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [speciality, setSpeciality] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<{ confirm?: string; password?: string }>({});
  const [loading, setLoading] = useState(false);
  const [pendingMessage, setPendingMessage] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const fe: typeof fieldError = {};
    if (password.length < 8) fe.password = "Password must be at least 8 characters.";
    if (confirm !== password) fe.confirm = "Passwords do not match.";
    setFieldError(fe);
    if (fe.password || fe.confirm) return;
    setLoading(true);
    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role,
          name: name.trim(),
          email: email.trim(),
          password,
          phone: phone.trim() || undefined,
          speciality: role === "DOCTOR" ? speciality.trim() : undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { status?: string; message?: string; error?: string };
      if (res.status === 201) {
        router.push("/patient");
        router.refresh();
        return;
      }
      if (res.status === 202) {
        setPendingMessage(data.message ?? "Thanks! Your doctor account is waiting for admin approval.");
        setLoading(false);
        return;
      }
      setError(data.error ?? "Could not create your account. Please try again.");
      setLoading(false);
    } catch {
      setError("Could not reach the server. Please try again.");
      setLoading(false);
    }
  }

  if (pendingMessage) {
    return (
      <div className="login-controls">
        <div role="status" className="grid gap-3 rounded-xl bg-emerald-50 p-4 text-emerald-900">
          <p className="flex items-start gap-2 font-semibold">
            <CircleCheck className="mt-0.5 size-5 shrink-0" aria-hidden />
            Request received
          </p>
          <p className="text-base">{pendingMessage}</p>
          <Link href="/login" className="inline-flex min-h-11 items-center font-semibold text-primary underline-offset-4 hover:underline">
            Back to sign in
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="login-controls">
      <form onSubmit={submit} className="login-form" noValidate={false}>
        <div role="group" aria-label="Account type" className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
          {([["PATIENT", "I'm a patient"], ["DOCTOR", "I'm a doctor"]] as const).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={role === value}
              onClick={() => setRole(value)}
              className={cn(
                "min-h-11 rounded-lg px-3 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                role === value ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>
        {role === "DOCTOR" && (
          <p className="text-sm text-muted-foreground">Doctor accounts are reviewed by the clinic admin before you can sign in.</p>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="su-name">Full name</Label>
          <Input id="su-name" autoComplete="name" required value={name} onChange={(e) => setName(e.target.value)} className="h-11 text-base" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="su-email">Email</Label>
          <Input id="su-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="h-11 text-base" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="su-phone">Phone (optional)</Label>
          <Input id="su-phone" type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="h-11 text-base" />
        </div>
        {role === "DOCTOR" && (
          <div className="space-y-1.5">
            <Label htmlFor="su-speciality">Speciality</Label>
            <Input id="su-speciality" list="su-speciality-list" required value={speciality} onChange={(e) => setSpeciality(e.target.value)} className="h-11 text-base" />
            <datalist id="su-speciality-list">
              <option value="General Physician" />
              <option value="Dentist" />
              <option value="Paediatrician" />
            </datalist>
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="su-password">Password</Label>
          <Input id="su-password" type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} aria-invalid={!!fieldError.password} aria-describedby="su-password-hint" className="h-11 text-base" />
          <p id="su-password-hint" className={cn("text-xs", fieldError.password ? "text-destructive" : "text-muted-foreground")}>
            {fieldError.password ?? "At least 8 characters."}
          </p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="su-confirm">Confirm password</Label>
          <Input id="su-confirm" type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} aria-invalid={!!fieldError.confirm} className="h-11 text-base" />
          {fieldError.confirm && <p role="alert" className="text-xs text-destructive">{fieldError.confirm}</p>}
        </div>
        {error && (
          <p role="alert" className="flex items-center gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
            <CircleAlert className="size-4 shrink-0" aria-hidden />
            {error}
          </p>
        )}
        <Button type="submit" size="lg" className="h-11 w-full" disabled={loading}>
          {loading ? "Creating account…" : role === "DOCTOR" ? "Request doctor account" : "Create account"}
          {loading ? <Loader2 className="animate-spin" aria-hidden /> : <ArrowRight aria-hidden />}
        </Button>
        <p className="text-sm text-muted-foreground">
          Already have an account?{" "}
          <Link href="/login" className="inline-flex min-h-8 items-center font-medium text-primary underline-offset-4 hover:underline">
            Sign in
          </Link>
        </p>
      </form>
    </div>
  );
}
