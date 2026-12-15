"use client";

import { useMemo, useState } from "react";
import { Pencil, Plus, Search } from "lucide-react";
import type { Role, UserAdminView } from "@/lib/contracts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { SectionHeader, StatusMessage, cardCls, fieldCls, formatWhen } from "./shared";
import { ROLES, UserDialog, roleLabel } from "./user-dialog";
import { DOCTORS } from "@/lib/clinic";

interface Props {
  users: UserAdminView[] | null;
  error: boolean;
  currentUserId: string;
  onChanged: () => void;
}

function ActiveBadge({ active, pending }: { active: boolean; pending?: boolean }) {
  if (pending) return <Badge className="h-6 rounded-full bg-amber-100 px-2.5 font-semibold text-amber-900">Pending</Badge>;
  return (
    <Badge className={cn("h-6 rounded-full px-2.5 font-semibold", active ? "bg-emerald-100 text-emerald-800" : "bg-muted text-muted-foreground")}>
      {active ? "Active" : "Inactive"}
    </Badge>
  );
}

function PendingApprovals({ users, onChanged }: { users: UserAdminView[]; onChanged: () => void }) {
  const [choice, setChoice] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<{ id: string; message: string } | null>(null);

  async function decide(u: UserAdminView, approve: boolean) {
    if (!approve && !window.confirm(`Reject ${u.name}'s doctor request? They will not be able to sign in.`)) return;
    setBusy(u.id);
    setErr(null);
    try {
      const res = await fetch(`/api/admin/users/${u.id}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(approve ? { active: true, doctorId: choice[u.id] ?? DOCTORS[0].id } : { active: false }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setErr({ id: u.id, message: d?.error ?? "Could not update request." });
        return;
      }
      onChanged();
    } catch {
      setErr({ id: u.id, message: "Network problem. Please try again." });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mb-4 rounded-[1.4rem] border border-amber-300 bg-amber-50 p-4 sm:p-6" aria-labelledby="pending-title" role="region">
      <h3 id="pending-title" className="text-lg font-semibold text-amber-950">
        Pending approval ({users.length})
      </h3>
      <ul className="mt-3 space-y-3">
        {users.map((u) => (
          <li key={u.id} className="rounded-2xl border border-amber-200 bg-background p-3 text-sm">
            <p className="font-medium break-words">{u.name}</p>
            <p className="text-xs break-all text-muted-foreground">
              {u.email}
              {u.phone ? ` · ${u.phone}` : ""}
            </p>
            <p className="mt-1 text-muted-foreground">
              Requested: {u.requestedSpeciality ?? "Not specified"} · Signed up {formatWhen(u.createdAt)}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <select
                aria-label={`Doctor profile for ${u.name}`}
                className={cn(fieldCls, "w-auto max-w-full")}
                value={choice[u.id] ?? DOCTORS[0].id}
                onChange={(e) => setChoice((c) => ({ ...c, [u.id]: e.target.value }))}
              >
                {DOCTORS.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.speciality})
                  </option>
                ))}
              </select>
              <Button className="h-11 px-3" disabled={busy === u.id} onClick={() => void decide(u, true)}>
                Approve
              </Button>
              <Button variant="destructive" className="h-11 px-3" disabled={busy === u.id} onClick={() => void decide(u, false)}>
                Reject
              </Button>
            </div>
            {err?.id === u.id && (
              <p role="alert" className="mt-2 text-xs text-destructive">
                {err.message}
              </p>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function UsersPanel({ users, error, currentUserId, onChanged }: Props) {
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<Role | "ALL">("ALL");
  const [dialog, setDialog] = useState<{ user: UserAdminView | null; nonce: number } | null>(null);
  const [rowError, setRowError] = useState<{ id: string; message: string } | null>(null);
  const [pending, setPending] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (users ?? []).filter(
      (u) => (roleFilter === "ALL" || u.role === roleFilter) && (!q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)),
    );
  }, [users, query, roleFilter]);

  async function toggleActive(u: UserAdminView) {
    setPending(u.id);
    setRowError(null);
    try {
      const res = await fetch(`/api/admin/users/${u.id}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: !u.active }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setRowError({ id: u.id, message: d?.error ?? "Could not update user." });
        return;
      }
      onChanged();
    } catch {
      setRowError({ id: u.id, message: "Network problem. Please try again." });
    } finally {
      setPending(null);
    }
  }

  const actions = (u: UserAdminView) => {
    const self = u.id === currentUserId;
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" className="h-11 px-3" onClick={() => setDialog({ user: u, nonce: Date.now() })} aria-label={`Edit ${u.name}`}>
          <Pencil />
          Edit
        </Button>
        <Button
          variant={u.active ? "destructive" : "secondary"}
          className="h-11 px-3"
          disabled={(self && u.active) || pending === u.id}
          title={self && u.active ? "You cannot deactivate your own account" : undefined}
          onClick={() => void toggleActive(u)}
        >
          {u.active ? "Deactivate" : "Activate"}
        </Button>
      </div>
    );
  };

  const rowErr = (u: UserAdminView) =>
    rowError?.id === u.id ? (
      <p role="alert" className="mt-1 text-xs text-destructive">
        {rowError.message}
      </p>
    ) : null;

  return (
    <section id="users" aria-labelledby="admin-users-title" className="min-w-0">
      <SectionHeader
        id="admin-users-title"
        title="Users"
        hint="Manage who can sign in and what they can do."
        action={
          <Button className="h-11 px-4" onClick={() => setDialog({ user: null, nonce: Date.now() })}>
            <Plus />
            Create user
          </Button>
        }
      />
      {users && users.some((u) => u.pendingApproval) && (
        <PendingApprovals users={users.filter((u) => u.pendingApproval)} onChanged={onChanged} />
      )}
      <div className={cardCls}>
        <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_12rem]">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <input
              type="search"
              aria-label="Search users by name or email"
              placeholder="Search name or email"
              className={cn(fieldCls, "pl-9")}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <select aria-label="Filter by role" className={fieldCls} value={roleFilter} onChange={(e) => setRoleFilter(e.target.value as Role | "ALL")}>
            <option value="ALL">All roles</option>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {roleLabel(r)}
              </option>
            ))}
          </select>
        </div>

        {!users ? (
          error ? (
            <StatusMessage tone="error">Could not load users. Retryingâ€¦</StatusMessage>
          ) : (
            <div className="space-y-2" aria-busy="true">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-14 rounded-xl" />
              ))}
            </div>
          )
        ) : filtered.length === 0 ? (
          <StatusMessage>{users.length === 0 ? "No users yet." : "No users match your search."}</StatusMessage>
        ) : (
          <>
            <p className="mb-2 text-xs text-muted-foreground" aria-live="polite">
              {filtered.length} of {users.length} users
            </p>
            <table className="hidden w-full text-left text-sm md:table">
              <thead className="text-xs tracking-wide text-muted-foreground uppercase">
                <tr>
                  <th className="pb-2 font-medium">Name</th>
                  <th className="pb-2 font-medium">Role</th>
                  <th className="pb-2 font-medium">Status</th>
                  <th className="pb-2 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map((u) => (
                  <tr key={u.id} className="align-middle">
                    <td className="max-w-[18rem] py-3 pr-3">
                      <p className="font-medium break-words">
                        {u.name}
                        {u.id === currentUserId ? <span className="ml-2 text-xs text-muted-foreground">(you)</span> : null}
                      </p>
                      <p className="text-xs break-all text-muted-foreground">{u.email}</p>
                    </td>
                    <td className="py-3 pr-3">
                      {roleLabel(u.role)}
                      {u.doctorId ? <span className="text-xs text-muted-foreground"> Â· {u.doctorId}</span> : null}
                    </td>
                    <td className="py-3 pr-3">
                      <ActiveBadge active={u.active} pending={u.pendingApproval} />
                    </td>
                    <td className="py-2">
                      <div className="flex flex-col items-end">
                        {actions(u)}
                        {rowErr(u)}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ul className="space-y-3 md:hidden">
              {filtered.map((u) => (
                <li key={u.id} className="rounded-2xl border border-border bg-background p-3 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium break-words">
                        {u.name}
                        {u.id === currentUserId ? <span className="ml-2 text-xs text-muted-foreground">(you)</span> : null}
                      </p>
                      <p className="text-xs break-all text-muted-foreground">{u.email}</p>
                    </div>
                    <ActiveBadge active={u.active} pending={u.pendingApproval} />
                  </div>
                  <p className="mt-2 text-muted-foreground">
                    {roleLabel(u.role)}
                    {u.doctorId ? ` Â· ${u.doctorId}` : ""}
                  </p>
                  <div className="mt-3">{actions(u)}</div>
                  {rowErr(u)}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      {dialog && (
        <UserDialog
          key={dialog.nonce}
          user={dialog.user}
          open
          isSelf={dialog.user?.id === currentUserId}
          onOpenChange={(o) => {
            if (!o) setDialog(null);
          }}
          onSaved={onChanged}
        />
      )}
    </section>
  );
}
