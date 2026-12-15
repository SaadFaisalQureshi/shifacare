"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, CircleAlert, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { homeFor } from "@/lib/home";
import type { SessionUser } from "@/lib/contracts";

const PASSWORD = "Demo123!";
const DEMOS = [
  { email: "reception@shifacare.example", label: "Reception", hint: "Front desk" },
  { email: "bilal@shifacare.example", label: "Bilal", hint: "Patient" },
  { email: "usama@shifacare.example", label: "Usama", hint: "Patient" },
  { email: "rabia@shifacare.example", label: "Rabia", hint: "Patient" },
  { email: "hira@shifacare.example", label: "Hira", hint: "Patient" },
  { email: "nadia@shifacare.example", label: "Dr. Nadia", hint: "Doctor" },
  { email: "kashif@shifacare.example", label: "Dr. Kashif", hint: "Doctor" },
  { email: "amna@shifacare.example", label: "Dr. Amna", hint: "Doctor" },
  { email: "admin@shifacare.example", label: "Admin", hint: "Clinic admin" },
];

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        setError(res.status === 403 && d.error ? d.error : "Invalid email or password");
        setLoading(false);
        return;
      }
      const data = (await res.json()) as { user: SessionUser };
      router.push(homeFor(data.user.role));
      router.refresh();
    } catch {
      setError("Could not reach the server. Please try again.");
      setLoading(false);
    }
  }

  return (
    <div className="login-controls">
      <Dialog open={forgotOpen} onOpenChange={setForgotOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Forgot your password?</DialogTitle>
            <DialogDescription>
              For security, passwords are reset by the ShifaCare reception desk. Please call the front desk or visit reception.
            </DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>
      <form onSubmit={submit} className="login-form">
        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@shifacare.example" className="h-10" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="password">Password</Label>
          <Input id="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="h-10" />
          <button type="button" onClick={() => setForgotOpen(true)} className="inline-flex min-h-8 items-center text-xs font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring">
            Forgot password?
          </button>
        </div>
        {error && (
            <p role="alert" className="flex items-center gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
              <CircleAlert className="size-4 shrink-0" aria-hidden />
            {error}
          </p>
        )}
        <Button type="submit" size="lg" className="h-10 w-full" disabled={loading}>
          {loading ? "Signing in…" : "Sign in"}
          {loading ? <Loader2 className="animate-spin" aria-hidden /> : <ArrowRight aria-hidden />}
        </Button>
        <p className="text-sm text-muted-foreground">
          New here?{" "}
          <Link href="/signup" className="inline-flex min-h-8 items-center font-medium text-primary underline-offset-4 hover:underline">
            Create an account
          </Link>
        </p>
      </form>
      <div className="login-demos">
        <div className="login-demo-heading">
          <h2>Demo accounts</h2>
          <p>Password <code>{PASSWORD}</code></p>
        </div>
        <div className="login-demo-options">
          {DEMOS.map((d) => (
            <button
              key={d.email}
              type="button"
              aria-pressed={email.trim().toLowerCase() === d.email}
              onClick={() => {
                setEmail(d.email);
                setPassword(PASSWORD);
                setError(null);
              }}
            >
              <strong>{d.label}</strong>{" "}
              <span>{d.hint}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
