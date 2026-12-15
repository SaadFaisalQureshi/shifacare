"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { SessionUser } from "@/lib/contracts";

const PASSWORD = "Demo123!";
const DEMOS = [
  { email: "reception@shifacare.example", label: "Reception", hint: "Front desk" },
  { email: "bilal@shifacare.example", label: "Bilal", hint: "Patient" },
  { email: "usama@shifacare.example", label: "Usama", hint: "Patient" },
  { email: "rabia@shifacare.example", label: "Rabia", hint: "Patient" },
  { email: "hira@shifacare.example", label: "Hira", hint: "Patient" },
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
        setError("Invalid email or password");
        setLoading(false);
        return;
      }
      const data = (await res.json()) as { user: SessionUser };
      router.push(data.user.role === "PATIENT" ? "/patient" : "/reception");
      router.refresh();
    } catch {
      setError("Could not reach the server. Please try again.");
      setLoading(false);
    }
  }

  return (
    <div className="fade-up w-full max-w-md space-y-5">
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
      <Card className="rounded-2xl shadow-lg shadow-primary/5">
        <CardHeader>
          <CardTitle className="text-xl">Welcome back</CardTitle>
          <CardDescription>Sign in to manage your appointments.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="space-y-4">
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
              <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" size="lg" className="h-10 w-full" disabled={loading}>
              {loading ? <Loader2 className="animate-spin" /> : <LogIn />}
              {loading ? "Signing in…" : "Sign in"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="rounded-2xl border border-dashed bg-secondary/50 p-4">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Demo accounts · password {PASSWORD}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {DEMOS.map((d) => (
            <button
              key={d.email}
              type="button"
              onClick={() => {
                setEmail(d.email);
                setPassword(PASSWORD);
                setError(null);
              }}
              className="rounded-full border bg-card px-3 py-1.5 text-left text-sm shadow-sm transition hover:border-primary hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
            >
              <span className="font-medium">{d.label}</span>
              <span className="ml-1.5 text-xs text-muted-foreground">{d.hint}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
