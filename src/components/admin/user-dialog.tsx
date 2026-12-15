"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import type { Role, UserAdminView } from "@/lib/contracts";
import { DOCTORS } from "@/lib/clinic";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { fieldCls } from "./shared";

export const ROLES: Role[] = ["PATIENT", "RECEPTION", "DOCTOR", "ADMIN"];
export const roleLabel = (r: Role) => r.charAt(0) + r.slice(1).toLowerCase();

interface Props {
  /** null = create mode */
  user: UserAdminView | null;
  open: boolean;
  isSelf: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: (u: UserAdminView) => void;
}

export function UserDialog({ user, open, isSelf, onOpenChange, onSaved }: Props) {
  // The parent re-mounts this component (via key) per target, so initial state is safe.
  const [name, setName] = useState(user?.name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [role, setRole] = useState<Role>(user?.role ?? "PATIENT");
  const [doctorId, setDoctorId] = useState(user?.doctorId ?? "");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const editing = !!user;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const local: string[] = [];
    if (!name.trim()) local.push("Name is required.");
    if (!editing && !/^\S+@\S+\.\S+$/.test(email.trim())) local.push("Enter a valid email address.");
    if (!editing && password.length < 8) local.push("Password must be at least 8 characters.");
    if (editing && password && password.length < 8) local.push("New password must be at least 8 characters.");
    if (role === "DOCTOR" && !doctorId) local.push("Choose which doctor profile this account is linked to.");
    if (local.length) {
      setErrors(local);
      return;
    }
    setBusy(true);
    setErrors([]);
    try {
      const doc = role === "DOCTOR" ? doctorId : null;
      const body = editing
        ? {
            name: name.trim(),
            phone: phone.trim() || null,
            ...(password ? { password } : {}),
            ...(!isSelf ? { role, doctorId: doc } : {}),
          }
        : { name: name.trim(), email: email.trim(), role, password, phone: phone.trim() || null, ...(doc ? { doctorId: doc } : {}) };
      const res = await fetch(editing ? `/api/admin/users/${user.id}` : "/api/admin/users", {
        method: editing ? "PATCH" : "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msgs: string[] = Array.isArray(data?.issues) && data.issues.length ? data.issues : [data?.error ?? "Something went wrong."];
        setErrors(msgs);
        return;
      }
      onSaved(data as UserAdminView);
      onOpenChange(false);
    } catch {
      setErrors(["Network problem. Please try again."]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto rounded-[1.4rem] bg-card p-5 sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-lg">{editing ? "Edit user" : "Create user"}</DialogTitle>
          <DialogDescription>
            {editing ? user.email : "The new account can sign in right away with this password."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-3" noValidate>
          <div className="grid gap-1.5">
            <Label htmlFor="u-name">Full name</Label>
            <input id="u-name" className={fieldCls} value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" required />
          </div>
          {!editing && (
            <div className="grid gap-1.5">
              <Label htmlFor="u-email">Email</Label>
              <input id="u-email" type="email" className={fieldCls} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" required />
            </div>
          )}
          <div className="grid gap-1.5">
            <Label htmlFor="u-role">Role</Label>
            <select id="u-role" className={fieldCls} value={role} disabled={editing && isSelf} onChange={(e) => setRole(e.target.value as Role)}>
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {roleLabel(r)}
                </option>
              ))}
            </select>
            {editing && isSelf ? <p className="text-xs text-muted-foreground">You cannot change your own role.</p> : null}
          </div>
          {role === "DOCTOR" && (
            <div className="grid gap-1.5">
              <Label htmlFor="u-doctor">Doctor profile</Label>
              <select id="u-doctor" className={fieldCls} value={doctorId} disabled={editing && isSelf} onChange={(e) => setDoctorId(e.target.value)}>
                <option value="">Select a doctor…</option>
                {DOCTORS.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.speciality})
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="grid gap-1.5">
            <Label htmlFor="u-phone">Phone (optional)</Label>
            <input id="u-phone" type="tel" className={fieldCls} value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="off" />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="u-pass">{editing ? "New password (optional)" : "Password"}</Label>
            <input
              id="u-pass"
              type="password"
              className={fieldCls}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              minLength={8}
              required={!editing}
              aria-describedby="u-pass-hint"
            />
            <p id="u-pass-hint" className="text-xs text-muted-foreground">
              At least 8 characters.
            </p>
          </div>
          {errors.length > 0 && (
            <div role="alert" className="rounded-xl border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
              <ul className="list-inside list-disc">
                {errors.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            </div>
          )}
          <DialogFooter className="mt-1 flex-col gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" className="h-11 px-4" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" className="h-11 px-5" disabled={busy}>
              {busy && <Loader2 className="animate-spin" />}
              {editing ? "Save changes" : "Create user"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
